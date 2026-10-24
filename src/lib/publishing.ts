/**
 * Scheduled publishing ([PRJ-6], cron-ready).
 *
 * A project becomes public at `scheduled_for`; until then it stays a draft. The
 * worker is a pure function of (database, clock) so it can be driven by a cron
 * endpoint later, by a queue job, or by a test with a frozen clock - there is no
 * timer inside this module.
 */
import { and, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { projects } from '@/lib/db/schema';
import { withTransaction, type DbExecutor } from '@/lib/db';
import { recordAudit } from '@/lib/services/audit';
import { nowMs, type ServiceContext } from '@/lib/services/context';
import { createRevision, snapshotOf } from '@/lib/services/revisions';
import { TAGS } from '@/lib/services/tags';
import type { Clock } from '@/lib/types';

export interface ScheduledPublishResult {
  readonly publishedIds: readonly string[];
  readonly scanned: number;
  readonly ranAt: number;
}

/** Projects whose schedule is due (draft with `scheduled_for <= now`). */
export async function listDueProjects(executor: DbExecutor, now: number): Promise<{ id: string; slug: string }[]> {
  return executor
    .select({ id: projects.id, slug: projects.slug })
    .from(projects)
    .where(
      and(
        isNotNull(projects.scheduledFor),
        lte(projects.scheduledFor, now),
        isNull(projects.publishedAt),
        isNull(projects.deletedAt),
      ),
    );
}

/**
 * Runs one publishing sweep ([PRJ-6]). Each project is published in its own
 * transaction so one bad row cannot block the rest of the sweep; the audit row
 * and the revision snapshot land with the change ([DB-5]).
 */
export async function runScheduledPublishing(
  context: ServiceContext,
  options: { readonly clock?: Clock; readonly limit?: number } = {},
): Promise<ScheduledPublishResult> {
  const clock = options.clock ?? context.clock;
  const ranAt = clock().getTime();
  const due = await listDueProjects(context.db, ranAt);
  const limited = options.limit ? due.slice(0, options.limit) : due;
  const publishedIds: string[] = [];
  for (const row of limited) {
    await withTransaction(context.db, async (tx) => {
      const executor = tx as unknown as DbExecutor;
      const fresh = await executor
        .select()
        .from(projects)
        .where(and(eq(projects.id, row.id), isNull(projects.publishedAt)))
        .limit(1);
      const before = fresh[0];
      if (!before) return;
      if (before.visibility === 'private') {
        // A private project must never be auto-published ([AUD-DAT-2]).
        await recordAudit(executor, context, {
          action: 'publishing.scheduled',
          entityType: 'project',
          entityId: row.id,
          before: { publishedAt: before.publishedAt, visibility: before.visibility },
          after: { skipped: 'private' },
        });
        return;
      }
      await tx
        .update(projects)
        .set({ publishedAt: nowMs(context), scheduledFor: null, updatedAt: nowMs(context) })
        .where(eq(projects.id, row.id));
      const afterRows = await executor.select().from(projects).where(eq(projects.id, row.id)).limit(1);
      const after = afterRows[0];
      if (!after) return;
      await createRevision(executor, context, {
        projectId: row.id,
        changeSummary: 'scheduled publish',
        snapshot: snapshotOf(after as unknown as Record<string, unknown>),
        source: 'schedule',
      });
      await recordAudit(executor, context, {
        action: 'publishing.scheduled',
        entityType: 'project',
        entityId: row.id,
        before: { publishedAt: before.publishedAt, scheduledFor: before.scheduledFor },
        after: { publishedAt: after.publishedAt, scheduledFor: after.scheduledFor },
      });
      publishedIds.push(row.id);
    });
  }
  if (context.invalidate && publishedIds.length > 0) {
    await context.invalidate([TAGS.projectList, TAGS.publishing]);
  }
  return { publishedIds, scanned: due.length, ranAt };
}

/** Schedules a publish by stamping `scheduled_for` ([PRJ-6]). */
export async function schedulePublish(
  context: ServiceContext,
  projectId: string,
  scheduledFor: number | null,
): Promise<void> {
  if (scheduledFor !== null && !Number.isFinite(scheduledFor)) {
    throw new TypeError('scheduledFor must be epoch milliseconds or null');
  }
  await withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const rows = await executor.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    const before = rows[0];
    if (!before) throw new Error('project not found: ' + projectId);
    await tx
      .update(projects)
      .set({ scheduledFor, updatedAt: nowMs(context) })
      .where(eq(projects.id, projectId));
    await recordAudit(executor, context, {
      action: 'publishing.scheduled',
      entityType: 'project',
      entityId: projectId,
      before: { scheduledFor: before.scheduledFor },
      after: { scheduledFor },
    });
    if (context.invalidate) await context.invalidate([TAGS.project(projectId), TAGS.publishing]);
  });
}
