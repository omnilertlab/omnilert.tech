/**
 * Release service ([PRJ-8]).
 *
 * Releases carry a strict semver, five categorised bullet lists (added, changed,
 * fixed, security, breaking) and a draft/published flag. The Markdown body is
 * rendered from the categories so the two can never disagree.
 */
import { and, asc, desc, eq } from 'drizzle-orm';
import { projectReleases, projectRoadmapItems, projects } from '@/lib/db/schema';
import { createId } from '@/lib/ids';
import { withTransaction, type DbExecutor } from '@/lib/db';
import { recordAudit } from '@/lib/services/audit';
import { conflict, notFound, validationError } from '@/lib/services/errors';
import { nowMs, withDb, type ServiceContext } from '@/lib/services/context';
import { releaseCreateSchema, releaseUpdateSchema, semverSchema } from '@/lib/services/schemas';
import { TAGS } from '@/lib/services/tags';

export type ReleaseRow = typeof projectReleases.$inferSelect;

export interface ReleaseCategories {
  readonly added: readonly string[];
  readonly changed: readonly string[];
  readonly fixed: readonly string[];
  readonly security: readonly string[];
  readonly breaking: readonly string[];
}

const CATEGORY_LABELS: readonly [keyof ReleaseCategories, string][] = [
  ['added', 'Added'],
  ['changed', 'Changed'],
  ['fixed', 'Fixed'],
  ['security', 'Security'],
  ['breaking', 'Breaking'],
];

/** Renders the categorised bullets as Markdown (single source of truth). */
export function renderReleaseBody(categories: ReleaseCategories): string {
  return CATEGORY_LABELS.filter(([key]) => categories[key].length > 0)
    .map(([key, label]) => '### ' + label + '\n\n' + categories[key].map((item) => '- ' + item).join('\n'))
    .join('\n\n');
}

/** Parses a semver string into comparable parts, or null when invalid. */
export function parseSemver(version: string): { major: number; minor: number; patch: number; prerelease: string | null } | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-.]+))?$/.exec(version);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

/** Total ordering helper used to keep the newest release on top. */
export function compareSemver(left: string, right: string): number {
  const a = parseSemver(left);
  const b = parseSemver(right);
  if (!a || !b) return left.localeCompare(right);
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

function parseInput<T>(schema: { safeParse: (value: unknown) => { success: boolean; data?: T; error?: { issues: { path: (string | number | symbol)[]; message: string }[] } } }, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error?.issues ?? [];
    throw validationError(issues.map((issue) => issue.path.join('.') + ': ' + issue.message).join('; ') || 'invalid input', { issues });
  }
  return result.data as T;
}

async function assertProjectExists(executor: DbExecutor, projectId: string): Promise<void> {
  const rows = await executor.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!rows[0]) throw notFound('project', projectId);
}

/** Lists releases newest first, optionally only published ones ([PRJ-8]). */
export async function listReleases(
  executor: DbExecutor,
  projectId: string,
  options: { publishedOnly?: boolean } = {},
): Promise<ReleaseRow[]> {
  const conditions = [eq(projectReleases.projectId, projectId)];
  if (options.publishedOnly) conditions.push(eq(projectReleases.isPublished, true));
  return executor
    .select()
    .from(projectReleases)
    .where(and(...conditions))
    .orderBy(desc(projectReleases.releasedAt), asc(projectReleases.version));
}

/** Reads one release by version. */
export async function getRelease(executor: DbExecutor, projectId: string, version: string): Promise<ReleaseRow | null> {
  const rows = await executor
    .select()
    .from(projectReleases)
    .where(and(eq(projectReleases.projectId, projectId), eq(projectReleases.version, version)))
    .limit(1);
  return rows[0] ?? null;
}

/** Creates a release draft ([PRJ-8]); the version is unique per project. */
export async function createRelease(context: ServiceContext, projectId: string, input: unknown): Promise<ReleaseRow> {
  const data = parseInput(releaseCreateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    await assertProjectExists(executor, projectId);
    const existing = await getRelease(executor, projectId, data.version);
    if (existing) throw conflict('release version already exists: ' + data.version, { version: data.version });
    const now = nowMs(txContext);
    const categories: ReleaseCategories = {
      added: data.added,
      changed: data.changed,
      fixed: data.fixed,
      security: data.security,
      breaking: data.breaking,
    };
    const id = createId(now);
    await tx.insert(projectReleases).values({
      id,
      projectId,
      version: data.version,
      title: data.title,
      bodyMarkdown: data.bodyMarkdown || renderReleaseBody(categories),
      addedJson: JSON.stringify(data.added),
      changedJson: JSON.stringify(data.changed),
      fixedJson: JSON.stringify(data.fixed),
      securityJson: JSON.stringify(data.security),
      breakingJson: JSON.stringify(data.breaking),
      isPrerelease: data.isPrerelease,
      isPublished: data.isPublished,
      compareUrl: data.compareUrl,
      releasedAt: data.releasedAt ?? now,
      createdAt: now,
      updatedAt: now,
    });
    const created = await getRelease(executor, projectId, data.version);
    if (!created) throw notFound('release', data.version);
    await recordAudit(executor, txContext, {
      action: 'release.create',
      entityType: 'project_release',
      entityId: id,
      before: null,
      after: { version: created.version, title: created.title, projectId, isPublished: created.isPublished },
    });
    await invalidate(context, [TAGS.releases(projectId), TAGS.project(projectId)]);
    return created;
  });
}

/** Updates a release; the version may change but must stay a valid, unique semver. */
export async function updateRelease(context: ServiceContext, releaseId: string, input: unknown): Promise<ReleaseRow> {
  const data = parseInput(releaseUpdateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const beforeRows = await executor.select().from(projectReleases).where(eq(projectReleases.id, releaseId)).limit(1);
    const before = beforeRows[0];
    if (!before) throw notFound('project_release', releaseId);
    if (data.version && data.version !== before.version) {
      if (!semverSchema.safeParse(data.version).success) throw validationError('invalid semver: ' + data.version);
      const clash = await getRelease(executor, before.projectId, data.version);
      if (clash) throw conflict('release version already exists: ' + data.version, { version: data.version });
    }
    const categories: ReleaseCategories = {
      added: data.added ?? (JSON.parse(before.addedJson) as string[]),
      changed: data.changed ?? (JSON.parse(before.changedJson) as string[]),
      fixed: data.fixed ?? (JSON.parse(before.fixedJson) as string[]),
      security: data.security ?? (JSON.parse(before.securityJson) as string[]),
      breaking: data.breaking ?? (JSON.parse(before.breakingJson) as string[]),
    };
    // Build the update set explicitly: the schema's update type refuses
    // `undefined` members, so optional input fields are stripped first.
    const patch: Record<string, unknown> = {
      addedJson: JSON.stringify(categories.added),
      changedJson: JSON.stringify(categories.changed),
      fixedJson: JSON.stringify(categories.fixed),
      securityJson: JSON.stringify(categories.security),
      breakingJson: JSON.stringify(categories.breaking),
      updatedAt: nowMs(txContext),
    };
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      // `releasedAt` is a NOT NULL integer column ([PRJ-8]): a null/absent
      // release date keeps the stored value instead of clearing it.
      if (key === 'releasedAt' && typeof value !== 'number') continue;
      patch[key] = value;
    }
    await tx.update(projectReleases).set(patch).where(eq(projectReleases.id, releaseId));
    const afterRows = await executor.select().from(projectReleases).where(eq(projectReleases.id, releaseId)).limit(1);
    const after = afterRows[0];
    if (!after) throw notFound('project_release', releaseId);
    await recordAudit(executor, txContext, {
      action: 'release.update',
      entityType: 'project_release',
      entityId: releaseId,
      before: { version: before.version, title: before.title, isPublished: before.isPublished },
      after: { version: after.version, title: after.title, isPublished: after.isPublished },
    });
    await invalidate(context, [TAGS.releases(before.projectId), TAGS.project(before.projectId)]);
    return after;
  });
}

/** Publishes a release ([PRJ-8]). */
export async function publishRelease(context: ServiceContext, releaseId: string): Promise<ReleaseRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const beforeRows = await executor.select().from(projectReleases).where(eq(projectReleases.id, releaseId)).limit(1);
    const before = beforeRows[0];
    if (!before) throw notFound('project_release', releaseId);
    const now = nowMs(txContext);
    await tx.update(projectReleases).set({ isPublished: true, updatedAt: now }).where(eq(projectReleases.id, releaseId));
    const afterRows = await executor.select().from(projectReleases).where(eq(projectReleases.id, releaseId)).limit(1);
    const after = afterRows[0];
    if (!after) throw notFound('project_release', releaseId);
    await recordAudit(executor, txContext, {
      action: 'release.publish',
      entityType: 'project_release',
      entityId: releaseId,
      before: { isPublished: before.isPublished },
      after: { isPublished: after.isPublished },
    });
    await invalidate(context, [TAGS.releases(before.projectId), TAGS.project(before.projectId)]);
    return after;
  });
}

/** Deletes a release draft ([PRJ-8]). */
export async function deleteRelease(context: ServiceContext, releaseId: string): Promise<void> {
  await withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const beforeRows = await executor.select().from(projectReleases).where(eq(projectReleases.id, releaseId)).limit(1);
    const before = beforeRows[0];
    if (!before) throw notFound('project_release', releaseId);
    if (before.isPublished) throw conflict('published releases cannot be deleted; unpublish first', { releaseId });
    await tx.delete(projectReleases).where(eq(projectReleases.id, releaseId));
    await recordAudit(executor, txContext, {
      action: 'release.update',
      entityType: 'project_release',
      entityId: releaseId,
      before: { version: before.version, deleted: false },
      after: { version: before.version, deleted: true },
    });
    await invalidate(context, [TAGS.releases(before.projectId), TAGS.project(before.projectId)]);
  });
}

/**
 * Converts a shipped roadmap item into a release draft ([PRJ-8]/[PRJ-9] hand-off):
 * the item is linked to the new release and marked shipped in one transaction.
 */
export async function releaseFromRoadmapItem(
  context: ServiceContext,
  roadmapItemId: string,
  input: unknown,
): Promise<{ release: ReleaseRow; roadmapItemId: string }> {
  const parsed = parseInput(releaseCreateSchema.pick({ version: true, title: true }), input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const itemRows = await executor.select().from(projectRoadmapItems).where(eq(projectRoadmapItems.id, roadmapItemId)).limit(1);
    const item = itemRows[0];
    if (!item) throw notFound('roadmap_item', roadmapItemId);
    const now = nowMs(txContext);
    const id = createId(now);
    const version = parsed.version;
    if (!semverSchema.safeParse(version).success) throw validationError('invalid semver: ' + version);
    if (await getRelease(executor, item.projectId, version)) {
      throw conflict('release version already exists: ' + version, { version });
    }
    const categories: ReleaseCategories = { added: [item.title], changed: [], fixed: [], security: [], breaking: [] };
    await tx.insert(projectReleases).values({
      id,
      projectId: item.projectId,
      version,
      title: parsed.title,
      bodyMarkdown: renderReleaseBody(categories),
      addedJson: JSON.stringify(categories.added),
      changedJson: '[]',
      fixedJson: '[]',
      securityJson: '[]',
      breakingJson: '[]',
      isPrerelease: false,
      isPublished: false,
      compareUrl: null,
      releasedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await tx
      .update(projectRoadmapItems)
      .set({ releaseId: id, status: 'shipped', shippedAt: now, updatedAt: now })
      .where(eq(projectRoadmapItems.id, roadmapItemId));
    await recordAudit(executor, txContext, {
      action: 'roadmap.convert',
      entityType: 'project_release',
      entityId: id,
      before: { roadmapItemId, status: item.status },
      after: { version, projectId: item.projectId, status: 'shipped' },
    });
    const created = await getRelease(executor, item.projectId, version);
    if (!created) throw notFound('release', version);
    await invalidate(context, [TAGS.releases(item.projectId), TAGS.roadmap(item.projectId), TAGS.project(item.projectId)]);
    return { release: created, roadmapItemId };
  });
}

async function invalidate(context: ServiceContext, tags: readonly string[]): Promise<void> {
  if (context.invalidate) await context.invalidate(tags);
}
