/**
 * Roadmap service ([PRJ-9]).
 *
 * Milestones carry a quarter label, a priority (1 highest) and a public flag, so
 * an internal-only item never leaks into the public timeline. Conversion to a
 * release draft lives in `releases.ts` so both sides of the hand-off share a
 * transaction.
 */
import { and, asc, eq } from 'drizzle-orm';
import { projectRoadmapItems, projects } from '@/lib/db/schema';
import { createId } from '@/lib/ids';
import { withTransaction, type DbExecutor } from '@/lib/db';
import { recordAudit } from '@/lib/services/audit';
import { notFound, validationError } from '@/lib/services/errors';
import { nowMs, withDb, type ServiceContext } from '@/lib/services/context';
import { roadmapCreateSchema, roadmapUpdateSchema } from '@/lib/services/schemas';
import { TAGS } from '@/lib/services/tags';

export type RoadmapItemRow = typeof projectRoadmapItems.$inferSelect;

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

/** Lists milestones ordered by quarter, priority then sort order ([PRJ-9]). */
export async function listRoadmapItems(
  executor: DbExecutor,
  projectId: string,
  options: { publicOnly?: boolean } = {},
): Promise<RoadmapItemRow[]> {
  const conditions = [eq(projectRoadmapItems.projectId, projectId)];
  if (options.publicOnly) conditions.push(eq(projectRoadmapItems.isPublic, true));
  return executor
    .select()
    .from(projectRoadmapItems)
    .where(and(...conditions))
    .orderBy(asc(projectRoadmapItems.quarterLabel), asc(projectRoadmapItems.priority), asc(projectRoadmapItems.sortOrder));
}

/** Reads one milestone. */
export async function getRoadmapItem(executor: DbExecutor, itemId: string): Promise<RoadmapItemRow | null> {
  const rows = await executor.select().from(projectRoadmapItems).where(eq(projectRoadmapItems.id, itemId)).limit(1);
  return rows[0] ?? null;
}

/** Creates a milestone ([PRJ-9]). */
export async function createRoadmapItem(context: ServiceContext, projectId: string, input: unknown): Promise<RoadmapItemRow> {
  const data = parseInput(roadmapCreateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    await assertProjectExists(executor, projectId);
    const now = nowMs(txContext);
    const id = createId(now);
    await tx.insert(projectRoadmapItems).values({
      ...data,
      id,
      projectId,
      shippedAt: data.status === 'shipped' ? now : null,
      createdAt: now,
      updatedAt: now,
    });
    const created = await getRoadmapItem(executor, id);
    if (!created) throw notFound('roadmap_item', id);
    await recordAudit(executor, txContext, {
      action: 'roadmap.create',
      entityType: 'roadmap_item',
      entityId: id,
      before: null,
      after: { title: created.title, status: created.status, quarterLabel: created.quarterLabel, projectId },
    });
    await invalidateRoadmap(context, projectId);
    return created;
  });
}

/** Updates a milestone; shipping stamps `shipped_at` exactly once ([PRJ-9]). */
export async function updateRoadmapItem(context: ServiceContext, itemId: string, input: unknown): Promise<RoadmapItemRow> {
  const data = parseInput(roadmapUpdateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getRoadmapItem(executor, itemId);
    if (!before) throw notFound('roadmap_item', itemId);
    const now = nowMs(txContext);
    const shippedAt =
      data.status === undefined
        ? before.shippedAt
        : data.status === 'shipped'
          ? before.shippedAt ?? now
          : null;
    await tx
      .update(projectRoadmapItems)
      .set({ ...data, shippedAt, updatedAt: now })
      .where(eq(projectRoadmapItems.id, itemId));
    const after = await getRoadmapItem(executor, itemId);
    if (!after) throw notFound('roadmap_item', itemId);
    await recordAudit(executor, txContext, {
      action: 'roadmap.update',
      entityType: 'roadmap_item',
      entityId: itemId,
      before: { title: before.title, status: before.status, priority: before.priority, isPublic: before.isPublic },
      after: { title: after.title, status: after.status, priority: after.priority, isPublic: after.isPublic },
    });
    await invalidateRoadmap(context, before.projectId);
    return after;
  });
}

/** Toggles the public flag ([PRJ-9]). */
export async function setRoadmapItemVisibility(
  context: ServiceContext,
  itemId: string,
  isPublic: boolean,
): Promise<RoadmapItemRow> {
  return updateRoadmapItem(context, itemId, { isPublic });
}

/** Deletes a milestone ([PRJ-9]). */
export async function deleteRoadmapItem(context: ServiceContext, itemId: string): Promise<void> {
  await withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getRoadmapItem(executor, itemId);
    if (!before) throw notFound('roadmap_item', itemId);
    await tx.delete(projectRoadmapItems).where(eq(projectRoadmapItems.id, itemId));
    await recordAudit(executor, txContext, {
      action: 'roadmap.delete',
      entityType: 'roadmap_item',
      entityId: itemId,
      before: { title: before.title, status: before.status, projectId: before.projectId },
      after: null,
    });
    await invalidateRoadmap(context, before.projectId);
  });
}

/** Grouped public timeline (quarter -> items) used by the roadmap board ([PRJ-9]). */
export async function roadmapByQuarter(
  executor: DbExecutor,
  projectId: string,
  options: { publicOnly?: boolean } = {},
): Promise<Record<string, RoadmapItemRow[]>> {
  const items = await listRoadmapItems(executor, projectId, options);
  const grouped: Record<string, RoadmapItemRow[]> = {};
  for (const item of items) {
    const bucket = grouped[item.quarterLabel] ?? [];
    bucket.push(item);
    grouped[item.quarterLabel] = bucket;
  }
  return grouped;
}

async function invalidateRoadmap(context: ServiceContext, projectId: string): Promise<void> {
  if (context.invalidate) await context.invalidate([TAGS.roadmap(projectId), TAGS.project(projectId)]);
}
