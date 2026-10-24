import 'server-only';
import { eq } from 'drizzle-orm';
import { projects } from '@/lib/db/schema';
import { nowMs, type ServiceContext } from '@/lib/services/context';
import { snapshotOf } from '@/lib/services/revisions';
import { createRevision } from '@/lib/services/revisions';
import { recordAudit } from '@/lib/services/audit';
import { createGithubClient, type GithubClient, type GithubRepo } from '@/lib/github/client';
import type { ProjectRow } from '@/lib/services/projects';

/**
 * GitHub synchronisation ([WHK-1], [AI-8]).
 *
 * A push or release webhook (or the admin "sync now" button) refreshes the
 * repository-derived numbers on a project. Operators can pin any of those fields
 * with `github_sync_lock_fields_json`: a locked field is never overwritten, which
 * is what stops a webhook from trampling a hand-written description.
 */

/** Fields a sync may write, in the order the admin UI lists them. */
export const GITHUB_SYNC_FIELDS = [
  'stars',
  'forks',
  'openIssues',
  'commits30d',
  'weeklyCommits12w',
  'languages',
  'githubSyncedAt',
] as const;

export type GithubSyncField = (typeof GITHUB_SYNC_FIELDS)[number];

export const COMMIT_WINDOW_DAYS = 30;
export const WEEKS_IN_HISTORY = 12;

/** Fields the operator pinned; malformed JSON means "nothing locked". */
export function lockedFields(row: Pick<ProjectRow, 'githubSyncLockFieldsJson'> | { githubSyncLockFieldsJson: string }): Set<string> {
  try {
    const parsed: unknown = JSON.parse(row.githubSyncLockFieldsJson);
    return new Set(Array.isArray(parsed) ? parsed.map((entry) => String(entry)) : []);
  } catch {
    return new Set();
  }
}

/** Repository slug from `github_repo`, or from a project link when that is empty. */
export function repoSlugFor(row: Pick<ProjectRow, 'githubRepo' | 'linksJson'> | { githubRepo: string | null; linksJson: string }): string | null {
  const direct = (row.githubRepo ?? '').trim();
  if (direct.length > 0) return direct;
  try {
    const links: unknown = JSON.parse(row.linksJson);
    if (!Array.isArray(links)) return null;
    for (const entry of links) {
      if (typeof entry !== 'object' || entry === null) continue;
      const url = String((entry as { url?: unknown }).url ?? '');
      const match = /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/?#]+)/.exec(url);
      if (match && match[1] && match[2]) return match[1] + '/' + match[2].replace(/\.git$/, '');
    }
  } catch {
    return null;
  }
  return null;
}

/** Twelve weekly buckets ending with the current week. */
export function weeklyCommitBuckets(commitDates: readonly string[], now: number): number[] {
  const buckets = new Array<number>(WEEKS_IN_HISTORY).fill(0);
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  for (const iso of commitDates) {
    const timestamp = Date.parse(iso);
    if (!Number.isFinite(timestamp)) continue;
    const ageMs = now - timestamp;
    if (ageMs < 0) continue;
    const weekIndex = WEEKS_IN_HISTORY - 1 - Math.floor(ageMs / weekMs);
    if (weekIndex < 0 || weekIndex >= WEEKS_IN_HISTORY) continue;
    buckets[weekIndex] = (buckets[weekIndex] ?? 0) + 1;
  }
  return buckets;
}

export interface SyncResult {
  readonly repo: string;
  readonly updated: readonly GithubSyncField[];
  readonly locked: readonly string[];
  readonly revisionId: string | null;
}

/** Pulls repository state and writes the unlocked fields ([AI-8]). */
export async function syncProjectFromGithub(
  context: ServiceContext,
  input: { readonly projectId: string; readonly client?: GithubClient; readonly token?: string | undefined },
): Promise<SyncResult> {
  const now = nowMs(context);
  const rows = await context.db.select().from(projects).where(eq(projects.id, input.projectId)).limit(1);
  const row = rows[0];
  if (!row) throw new Error('project not found: ' + input.projectId);
  const slug = repoSlugFor(row);
  if (!slug) throw new Error('project has no GitHub repository: ' + input.projectId);

  const client = input.client ?? createGithubClient({ token: input.token, now: () => now });
  const repo: GithubRepo = await client.getRepo(slug);
  const since = new Date(now - COMMIT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const commits = await client.listCommits(slug, since).catch(() => []);

  const locked = lockedFields(row);
  const updated: GithubSyncField[] = [];
  const patch: Record<string, unknown> = {};
  const consider = (field: GithubSyncField, value: unknown): void => {
    if (locked.has(field)) return;
    patch[field] = value;
    updated.push(field);
  };
  consider('stars', repo.stars);
  consider('forks', repo.forks);
  consider('openIssues', repo.openIssues);
  consider('commits30d', commits.length);
  consider('weeklyCommits12w', JSON.stringify(weeklyCommitBuckets(commits.map((commit) => commit.date), now)));
  consider('languages', JSON.stringify(repo.languages));
  consider('githubSyncedAt', now);

  let revisionId: string | null = null;
  if (Object.keys(patch).length > 0) {
    await context.db
      .update(projects)
      .set({ ...patch, updatedAt: now })
      .where(eq(projects.id, row.id));
    const after = await context.db.select().from(projects).where(eq(projects.id, row.id)).limit(1);
    const created = await createRevision(context.db, context, {
      projectId: row.id,
      changeSummary: 'GitHub sync updated ' + updated.join(', '),
      snapshot: snapshotOf(after[0] as unknown as Record<string, unknown>),
      source: 'github',
    });
    revisionId = created.id;
  }

  await recordAudit(context.db, context, {
    action: 'webhook.github',
    entityType: 'project',
    entityId: row.id,
    before: { stars: row.stars, forks: row.forks, openIssues: row.openIssues, commits30d: row.commits30d },
    after: { repo: repo.fullName, updated, locked: [...locked] },
  });
  return { repo: repo.fullName, updated, locked: [...locked], revisionId };
}