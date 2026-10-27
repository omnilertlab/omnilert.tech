/** [REV-1] [REV-3] [REV-5] Revision history, diffs and rollback */
/**
 * Revision history ([PRJ-5]).
 *
 * Every mutation snapshots the project into `project_revisions` inside the same
 * transaction ([DB-5]). History is append-only: `restoreRevision` writes a NEW
 * revision whose snapshot equals the old one, so the audit trail always explains
 * how the current state came to be.
 */
import { and, desc, eq } from 'drizzle-orm';
import { projectRevisions, projects } from '@/lib/db/schema';
import type { DbExecutor } from '@/lib/db';
import type { ServiceContext } from '@/lib/services/context';
import { nowMs } from '@/lib/services/context';
import { recordAudit } from '@/lib/services/audit';
import { notFound, validationError } from '@/lib/services/errors';
import { createId } from '@/lib/ids';

export interface ProjectSnapshot {
  readonly [key: string]: unknown;
}

export interface RevisionSummary {
  readonly id: string;
  readonly revisionNumber: number;
  readonly changeSummary: string;
  readonly authorLabel: string;
  readonly source: string;
  readonly createdAt: number;
}

/** Snapshot payload stored in `snapshot_json`: the full project row at that moment. */
export function snapshotOf(row: Record<string, unknown>): ProjectSnapshot {
  return JSON.parse(JSON.stringify(row)) as ProjectSnapshot;
}

/** Next revision number for a project (1-based, gap-free per project). */
async function nextRevisionNumber(executor: DbExecutor, projectId: string): Promise<number> {
  const rows = await executor
    .select({ revisionNumber: projectRevisions.revisionNumber })
    .from(projectRevisions)
    .where(eq(projectRevisions.projectId, projectId))
    .orderBy(desc(projectRevisions.revisionNumber))
    .limit(1);
  const latest = rows[0]?.revisionNumber ?? 0;
  return latest + 1;
}

/**
 * Appends a revision row. Called from inside every projects.ts mutation so the
 * snapshot and the change commit together.
 */
export async function createRevision(
  executor: DbExecutor,
  context: ServiceContext,
  input: {
    readonly projectId: string;
    readonly changeSummary: string;
    readonly snapshot: ProjectSnapshot;
    readonly source?: string;
  },
): Promise<{ id: string; revisionNumber: number }> {
  const revisionNumber = await nextRevisionNumber(executor, input.projectId);
  const id = createId(nowMs(context));
  await executor.insert(projectRevisions).values({
    id,
    projectId: input.projectId,
    revisionNumber,
    snapshotJson: JSON.stringify(input.snapshot),
    changeSummary: input.changeSummary.slice(0, 500),
    authorId: context.actor.id,
    authorLabel: context.actor.label,
    source: input.source ?? 'admin',
    createdAt: nowMs(context),
  });
  await recordAudit(executor, context, {
    action: 'revision.create',
    entityType: 'project_revision',
    entityId: id,
    after: { projectId: input.projectId, revisionNumber, changeSummary: input.changeSummary },
  });
  return { id, revisionNumber };
}

/** Lists revision summaries newest first ([PRJ-5]). */
export async function listRevisions(
  executor: DbExecutor,
  projectId: string,
  options: { limit?: number } = {},
): Promise<RevisionSummary[]> {
  const rows = await executor
    .select({
      id: projectRevisions.id,
      revisionNumber: projectRevisions.revisionNumber,
      changeSummary: projectRevisions.changeSummary,
      authorLabel: projectRevisions.authorLabel,
      source: projectRevisions.source,
      createdAt: projectRevisions.createdAt,
    })
    .from(projectRevisions)
    .where(eq(projectRevisions.projectId, projectId))
    .orderBy(desc(projectRevisions.revisionNumber))
    .limit(options.limit ?? 50);
  return rows.map((row) => ({ ...row }));
}

/** Reads one revision including its snapshot. */
export async function getRevision(
  executor: DbExecutor,
  projectId: string,
  revisionNumber: number,
): Promise<{ id: string; revisionNumber: number; changeSummary: string; snapshot: ProjectSnapshot; createdAt: number }> {
  const rows = await executor
    .select()
    .from(projectRevisions)
    .where(and(eq(projectRevisions.projectId, projectId), eq(projectRevisions.revisionNumber, revisionNumber)))
    .limit(1);
  const row = rows[0];
  if (!row) throw notFound('revision', projectId + '#' + String(revisionNumber));
  return {
    id: row.id,
    revisionNumber: row.revisionNumber,
    changeSummary: row.changeSummary,
    snapshot: JSON.parse(row.snapshotJson) as ProjectSnapshot,
    createdAt: row.createdAt,
  };
}


export interface SnapshotDiff {
  readonly changedFields: readonly string[];
  readonly summary: string;
}

/** Field-level diff between two snapshots, used for `changeSummary` and the UI. */
export function diffSnapshots(before: ProjectSnapshot, after: ProjectSnapshot): SnapshotDiff {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changedFields: string[] = [];
  for (const key of [...keys].sort()) {
    const left = JSON.stringify(before[key] ?? null);
    const right = JSON.stringify(after[key] ?? null);
    if (left !== right) changedFields.push(key);
  }
  const summary = changedFields.length === 0 ? 'no field changes' : 'changed: ' + changedFields.join(', ');
  return { changedFields, summary };
}

/**
 * Restores a project from a revision as a NEW revision ([PRJ-5]): history is
 * never rewritten, the restore itself is auditable, and the restored state is
 * snapshotted so the next diff starts from the restored values.
 */
export async function restoreRevision(
  executor: DbExecutor,
  context: ServiceContext,
  input: { readonly projectId: string; readonly revisionNumber: number },
): Promise<{ revisionNumber: number; restoredFrom: number }> {
  const target = await getRevision(executor, input.projectId, input.revisionNumber);
  const currentRows = await executor.select().from(projects).where(eq(projects.id, input.projectId)).limit(1);
  const current = currentRows[0];
  if (!current) throw notFound('project', input.projectId);
  if (target.snapshot.slug !== current.slug) {
    throw validationError('revision snapshot belongs to a different slug; restore is refused', {
      snapshotSlug: target.snapshot.slug,
      currentSlug: current.slug,
    });
  }
  const { id: _ignoredId, createdAt: _ignoredCreatedAt, updatedAt: _ignoredUpdatedAt, ...restorable } = target.snapshot as Record<string, unknown>;
  void _ignoredId;
  void _ignoredCreatedAt;
  void _ignoredUpdatedAt;
  const now = nowMs(context);
  const patch: Record<string, unknown> = { ...restorable, updatedAt: now };
  delete patch.id;
  await executor.update(projects).set(patch).where(eq(projects.id, input.projectId));
  const created = await createRevision(executor, context, {
    projectId: input.projectId,
    changeSummary: 'restored from revision ' + String(input.revisionNumber),
    snapshot: { ...restorable, id: input.projectId, updatedAt: now },
    source: 'rollback',
  });
  await recordAudit(executor, context, {
    action: 'revision.restore',
    entityType: 'project',
    entityId: input.projectId,
    before: snapshotOf(current as Record<string, unknown>),
    after: restorable,
    metadata: { restoredFrom: input.revisionNumber, newRevision: created.revisionNumber },
  });
  return { revisionNumber: created.revisionNumber, restoredFrom: input.revisionNumber };
}
