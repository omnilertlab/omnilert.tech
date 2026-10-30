/**
 * Documentation tree service ([PRJ-7]).
 *
 * Docs hang off a project with a slug that is unique per project, maintain their
 * own `token_estimate` on every write (so the agent Markdown budget never drifts)
 * and can be published or kept as drafts. Every mutation is transactional and
 * audited ([DB-5]).
 */
import { and, asc, eq } from 'drizzle-orm';
import { projectDocs, projects } from '@/lib/db/schema';
import { createId } from '@/lib/ids';
import { withTransaction, type DbExecutor } from '@/lib/db';
import { estimateTokens } from '@/lib/math';
import { recordAudit } from '@/lib/services/audit';
import { conflict, notFound, validationError } from '@/lib/services/errors';
import { nowMs, withDb, type ServiceContext } from '@/lib/services/context';
import { docCreateSchema, docReorderSchema, docUpdateSchema } from '@/lib/services/schemas';
import { TAGS } from '@/lib/services/tags';

export type ProjectDocRow = typeof projectDocs.$inferSelect;

export interface DocTreeNode extends ProjectDocRow {
  readonly children: readonly DocTreeNode[];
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

async function assertDocSlugFree(executor: DbExecutor, projectId: string, slug: string, ignoreId?: string): Promise<void> {
  const rows = await executor
    .select({ id: projectDocs.id })
    .from(projectDocs)
    .where(and(eq(projectDocs.projectId, projectId), eq(projectDocs.slug, slug)))
    .limit(1);
  const existing = rows[0];
  if (existing && existing.id !== ignoreId) throw conflict('doc slug already used in this project: ' + slug, { slug, projectId });
}

/** Docs counted toward project health ([PRJ-10] seam). */
export async function countPublishedDocs(executor: DbExecutor, projectId: string): Promise<number> {
  const rows = await executor
    .select({ id: projectDocs.id })
    .from(projectDocs)
    .where(and(eq(projectDocs.projectId, projectId), eq(projectDocs.isPublished, true)));
  return rows.length;
}

/** Lists docs for a project, optionally only the published ones ([PRJ-7]). */
export async function listDocs(
  executor: DbExecutor,
  projectId: string,
  options: { publishedOnly?: boolean } = {},
): Promise<ProjectDocRow[]> {
  const conditions = [eq(projectDocs.projectId, projectId)];
  if (options.publishedOnly) conditions.push(eq(projectDocs.isPublished, true));
  return executor
    .select()
    .from(projectDocs)
    .where(and(...conditions))
    .orderBy(asc(projectDocs.sortOrder), asc(projectDocs.slug));
}

/** Reads one doc by slug within a project ([PRJ-7]). */
export async function getDocBySlug(
  executor: DbExecutor,
  projectId: string,
  slug: string,
): Promise<ProjectDocRow | null> {
  const rows = await executor
    .select()
    .from(projectDocs)
    .where(and(eq(projectDocs.projectId, projectId), eq(projectDocs.slug, slug)))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Doc tree: grouped by `section` and ordered by `sort_order`. The platform's
 * documentation has two levels (section -> page), which is what the sidebar and
 * the agent Markdown index both render.
 */
export async function getDocTree(
  executor: DbExecutor,
  projectId: string,
  options: { publishedOnly?: boolean } = {},
): Promise<DocTreeNode[]> {
  const docs = await listDocs(executor, projectId, options);
  return docs.map((doc) => ({ ...doc, children: [] }));
}

/** Creates a doc; `token_estimate` is derived from the body on write ([PRJ-7]). */
export async function createDoc(context: ServiceContext, projectId: string, input: unknown): Promise<ProjectDocRow> {
  const data = parseInput(docCreateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    await assertProjectExists(executor, projectId);
    await assertDocSlugFree(executor, projectId, data.slug);
    const now = nowMs(txContext);
    const id = createId(now);
    await tx.insert(projectDocs).values({
      ...data,
      id,
      projectId,
      tokenEstimate: estimateTokens(data.bodyMarkdown),
      createdAt: now,
      updatedAt: now,
    });
    const created = await getDocBySlug(executor, projectId, data.slug);
    if (!created) throw notFound('doc', data.slug);
    await recordAudit(executor, txContext, {
      action: 'doc.create',
      entityType: 'project_doc',
      entityId: created.id,
      before: null,
      after: { slug: created.slug, title: created.title, projectId, tokenEstimate: created.tokenEstimate },
    });
    await invalidate(context, docTags(projectId));
    return created;
  });
}

/**
 * The cache tags a doc mutation invalidates. A studio guide has no project, and
 * every per-project tag builder refuses a null id, so the two cases get different
 * tags rather than a cast ([PUB-11]).
 */
function docTags(projectId: string | null): string[] {
  return projectId === null ? [TAGS.guides] : [TAGS.docs(projectId), TAGS.project(projectId)];
}

/** Updates a doc and recomputes its token estimate ([PRJ-7]). */
export async function updateDoc(context: ServiceContext, docId: string, input: unknown): Promise<ProjectDocRow> {
  const data = parseInput(docUpdateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const beforeRows = await executor.select().from(projectDocs).where(eq(projectDocs.id, docId)).limit(1);
    const before = beforeRows[0];
    if (!before) throw notFound('project_doc', docId);
    // A studio guide has no project, so there is no project scope to collide in.
    if (data.slug && data.slug !== before.slug && before.projectId !== null) {
      await assertDocSlugFree(executor, before.projectId, data.slug, docId);
    }
    const body = data.bodyMarkdown ?? before.bodyMarkdown;
    await tx
      .update(projectDocs)
      .set({ ...data, tokenEstimate: estimateTokens(body), updatedAt: nowMs(txContext) })
      .where(eq(projectDocs.id, docId));
    const afterRows = await executor.select().from(projectDocs).where(eq(projectDocs.id, docId)).limit(1);
    const after = afterRows[0];
    if (!after) throw notFound('project_doc', docId);
    await recordAudit(executor, txContext, {
      action: 'doc.update',
      entityType: 'project_doc',
      entityId: docId,
      before: { slug: before.slug, title: before.title, tokenEstimate: before.tokenEstimate },
      after: { slug: after.slug, title: after.title, tokenEstimate: after.tokenEstimate },
    });
    await invalidate(context, docTags(before.projectId));
    return after;
  });
}

/** Publishes or unpublishes a doc ([PRJ-7]). */
export async function setDocPublished(context: ServiceContext, docId: string, isPublished: boolean): Promise<ProjectDocRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const beforeRows = await executor.select().from(projectDocs).where(eq(projectDocs.id, docId)).limit(1);
    const before = beforeRows[0];
    if (!before) throw notFound('project_doc', docId);
    await tx.update(projectDocs).set({ isPublished, updatedAt: nowMs(txContext) }).where(eq(projectDocs.id, docId));
    const afterRows = await executor.select().from(projectDocs).where(eq(projectDocs.id, docId)).limit(1);
    const after = afterRows[0];
    if (!after) throw notFound('project_doc', docId);
    await recordAudit(executor, txContext, {
      action: 'doc.publish',
      entityType: 'project_doc',
      entityId: docId,
      before: { isPublished: before.isPublished },
      after: { isPublished: after.isPublished },
    });
    await invalidate(context, docTags(before.projectId));
    return after;
  });
}

/** Deletes a doc ([PRJ-7]). */
export async function deleteDoc(context: ServiceContext, docId: string): Promise<void> {
  await withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const beforeRows = await executor.select().from(projectDocs).where(eq(projectDocs.id, docId)).limit(1);
    const before = beforeRows[0];
    if (!before) throw notFound('project_doc', docId);
    await tx.delete(projectDocs).where(eq(projectDocs.id, docId));
    await recordAudit(executor, txContext, {
      action: 'doc.delete',
      entityType: 'project_doc',
      entityId: docId,
      before: { slug: before.slug, title: before.title, projectId: before.projectId },
      after: null,
    });
    await invalidate(context, docTags(before.projectId));
  });
}

/** Reorders docs in one transaction ([PRJ-7]). */
export async function reorderDocs(context: ServiceContext, projectId: string, input: unknown): Promise<number> {
  const data = parseInput(docReorderSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const now = nowMs(txContext);
    for (const entry of data.entries) {
      await tx
        .update(projectDocs)
        .set({ sortOrder: entry.sortOrder, updatedAt: now })
        .where(and(eq(projectDocs.id, entry.id), eq(projectDocs.projectId, projectId)));
    }
    await recordAudit(executor, txContext, {
      action: 'doc.reorder',
      entityType: 'project',
      entityId: projectId,
      after: { entries: data.entries },
    });
    await invalidate(context, [TAGS.docs(projectId), TAGS.project(projectId)]);
    return data.entries.length;
  });
}

/** Counts docs and tokens for the health score and the agent budget ([PRJ-10]). */
export async function docStats(executor: DbExecutor, projectId: string): Promise<{ total: number; published: number; tokens: number }> {
  const docs = await listDocs(executor, projectId);
  return {
    total: docs.length,
    published: docs.filter((doc) => doc.isPublished).length,
    tokens: docs.reduce((sum, doc) => sum + doc.tokenEstimate, 0),
  };
}

async function invalidate(context: ServiceContext, tags: readonly string[]): Promise<void> {
  if (context.invalidate) await context.invalidate(tags);
}

/** Reads a doc (draft or published) by id ([PRJ-7]). */
export async function getDocById(executor: DbExecutor, docId: string): Promise<ProjectDocRow | null> {
  const rows = await executor.select().from(projectDocs).where(eq(projectDocs.id, docId)).limit(1);
  return rows[0] ?? null;
}
