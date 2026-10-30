/**
 * Project lifecycle service ([PRJ-1]..[PRJ-6], [PRJ-16]).
 *
 * All mutations run inside a single LibSQL transaction ([DB-5]) that also writes
 * the `project_revisions` snapshot and the `audit_logs` row, so a failure leaves
 * no half-applied project behind. Reads never see soft-deleted rows.
 */
import { and, asc, eq, isNull, ne, or } from 'drizzle-orm';
import {
  projectDocs,
  projectRelationships,
  projectReleases,
  projectRevisions,
  projectRoadmapItems,
  projectSlugRedirects,
  projects,
  auditLogs,
  type ProjectStatus,
  type ProjectVisibility,
} from '@/lib/db/schema';
import { createId } from '@/lib/ids';
import { withTransaction, type DbExecutor } from '@/lib/db';
import { estimateTokens } from '@/lib/math';
import { recordAudit } from '@/lib/services/audit';
import { notFound, conflict, validationError, illegalTransition } from '@/lib/services/errors';
import { nowMs, withDb, type ServiceContext } from '@/lib/services/context';
import { createRevision, snapshotOf } from '@/lib/services/revisions';
import {
  canTransitionStatus,
  canTransitionVisibility,
  isPubliclyListable,
  PROJECT_STATUS_TRANSITIONS,
  PROJECT_VISIBILITY_TRANSITIONS,
} from '@/lib/services/transitions';
import {
  projectCloneSchema,
  projectCreateSchema,
  projectReorderSchema,
  projectUpdateSchema,
} from '@/lib/services/schemas';
import { TAGS } from '@/lib/services/tags';

export type ProjectRow = typeof projects.$inferSelect;

export interface ProjectListFilter {
  readonly includeDeleted?: boolean;
  readonly includePrivate?: boolean;
  readonly featuredOnly?: boolean;
  readonly divisionId?: string;
  readonly status?: ProjectStatus;
}

/** Reads a project by id, excluding soft-deleted rows unless asked ([PRJ-2]). */
export async function getProjectById(
  executor: DbExecutor,
  id: string,
  options: { includeDeleted?: boolean } = {},
): Promise<ProjectRow | null> {
  const rows = await executor
    .select()
    .from(projects)
    .where(options.includeDeleted ? eq(projects.id, id) : and(eq(projects.id, id), isNull(projects.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Resolves a slug to a project, following `project_slug_redirects` ([PRJ-14] seam):
 * unknown slugs return `{ project: null, redirectTo: null }` rather than throwing.
 */
export async function resolveSlug(
  executor: DbExecutor,
  slug: string,
): Promise<{ project: ProjectRow | null; redirectTo: string | null }> {
  const direct = await executor
    .select()
    .from(projects)
    .where(and(eq(projects.slug, slug), isNull(projects.deletedAt)))
    .limit(1);
  if (direct[0]) return { project: direct[0], redirectTo: null };
  const redirect = await executor
    .select({ newSlug: projectSlugRedirects.newSlug })
    .from(projectSlugRedirects)
    .where(eq(projectSlugRedirects.oldSlug, slug))
    .limit(1);
  const newSlug = redirect[0]?.newSlug ?? null;
  if (!newSlug) return { project: null, redirectTo: null };
  const target = await executor
    .select()
    .from(projects)
    .where(and(eq(projects.slug, newSlug), isNull(projects.deletedAt)))
    .limit(1);
  return { project: target[0] ?? null, redirectTo: newSlug };
}

/** Lists projects, hiding private/unlisted rows and drafts unless asked. */
export async function listProjects(
  executor: DbExecutor,
  filter: ProjectListFilter = {},
): Promise<ProjectRow[]> {
  const conditions = [];
  if (!filter.includeDeleted) conditions.push(isNull(projects.deletedAt));
  if (!filter.includePrivate) conditions.push(eq(projects.visibility, 'public'));
  if (filter.featuredOnly) conditions.push(eq(projects.featured, true));
  if (filter.divisionId) conditions.push(eq(projects.divisionId, filter.divisionId));
  if (filter.status) conditions.push(eq(projects.status, filter.status));
  const where = conditions.length === 0 ? undefined : conditions.length === 1 ? conditions[0] : and(...conditions);
  const rows = await executor
    .select()
    .from(projects)
    .where(where)
    .orderBy(asc(projects.sortOrder), asc(projects.slug));
  return filter.includePrivate ? rows : rows.filter((row) => isPubliclyListable(row.status, row.visibility));
}

function parseInput<T>(schema: { safeParse: (value: unknown) => { success: boolean; data?: T; error?: { issues: { path: (string | number | symbol)[]; message: string }[] } } }, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error?.issues ?? [];
    throw validationError(
      issues.map((issue) => issue.path.join('.') + ': ' + issue.message).join('; ') || 'invalid input',
      { issues },
    );
  }
  return result.data as T;
}

/** Ensures a slug is free, considering live projects and historical redirects. */
async function assertSlugFree(executor: DbExecutor, slug: string, ignoreProjectId?: string): Promise<void> {
  const taken = await executor
    .select({ id: projects.id })
    .from(projects)
    .where(ignoreProjectId ? and(eq(projects.slug, slug), ne(projects.id, ignoreProjectId)) : eq(projects.slug, slug))
    .limit(1);
  if (taken[0]) throw conflict('slug already in use: ' + slug, { slug });
  const redirected = await executor
    .select({ oldSlug: projectSlugRedirects.oldSlug })
    .from(projectSlugRedirects)
    .where(eq(projectSlugRedirects.oldSlug, slug))
    .limit(1);
  if (redirected[0]) throw conflict('slug is reserved by a historical redirect: ' + slug, { slug });
}

async function nextProjectSortOrder(executor: DbExecutor): Promise<number> {
  const rows = await executor.select({ sortOrder: projects.sortOrder }).from(projects);
  return rows.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1;
}

/** Snapshot + audit for one project mutation, shared by every writer below. */
async function commitProjectChange(
  context: ServiceContext,
  input: {
    readonly before: ProjectRow | null;
    readonly after: ProjectRow;
    readonly action: Parameters<typeof recordAudit>[2]['action'];
    readonly changeSummary: string;
    readonly metadata?: Readonly<Record<string, unknown>>;
  },
): Promise<void> {
  await createRevision(context.db, context, {
    projectId: input.after.id,
    changeSummary: input.changeSummary,
    // A revision records the state the project is LEAVING, so the history shows
    // what an edit changed ([PRJ-5]); the new state is its own revision and the
    // audit row below carries both sides.
    snapshot: snapshotOf((input.before ?? input.after) as unknown as Record<string, unknown>),
  });
  await recordAudit(context.db, context, {
    action: input.action,
    entityType: 'project',
    entityId: input.after.id,
    before: input.before ? snapshotOf(input.before as unknown as Record<string, unknown>) : null,
    after: snapshotOf(input.after as unknown as Record<string, unknown>),
    ...(input.metadata ? { metadata: input.metadata } : {}),
  });
}

async function invalidate(context: ServiceContext, tags: readonly string[]): Promise<void> {
  if (context.invalidate) await context.invalidate(tags);
}

/** Creates a project ([PRJ-1]) and its first revision, atomically. */
export async function createProject(context: ServiceContext, input: unknown): Promise<ProjectRow> {
  const data = parseInput(projectCreateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const txContext = withDb(context, tx as unknown as DbExecutor);
    await assertSlugFree(tx as unknown as DbExecutor, data.slug);
    const now = nowMs(txContext);
    const id = createId(now);
    const sortOrder = await nextProjectSortOrder(tx as unknown as DbExecutor);
    const { tags: _tags, ...rest } = data;
    void _tags;
    await tx.insert(projects).values({
      ...rest,
      id,
      sortOrder,
      publishedAt: null,
      scheduledFor: data.scheduledFor ?? null,
      createdAt: now,
      updatedAt: now,
    });
    const created = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!created) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before: null,
      after: created,
      action: 'project.create',
      changeSummary: 'created project ' + created.slug,
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(created.slug)]);
    return created;
  });
}

/** Updates mutable fields ([PRJ-2]); the slug is immutable here by design. */
export async function updateProject(context: ServiceContext, id: string, input: unknown): Promise<ProjectRow> {
  const data = parseInput(projectUpdateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const txContext = withDb(context, tx as unknown as DbExecutor);
    const before = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (before.deletedAt !== null) throw conflict('project is soft-deleted; restore it first', { id });
    if (data.status && !canTransitionStatus(before.status, data.status)) {
      throw illegalTransition(before.status, data.status, PROJECT_STATUS_TRANSITIONS[before.status]);
    }
    if (data.visibility && !canTransitionVisibility(before.visibility, data.visibility)) {
      throw illegalTransition(before.visibility, data.visibility, PROJECT_VISIBILITY_TRANSITIONS[before.visibility]);
    }
    await tx
      .update(projects)
      .set({ ...data, updatedAt: nowMs(txContext) })
      .where(eq(projects.id, id));
    const after = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before,
      after,
      action: 'project.update',
      changeSummary: 'updated project ' + after.slug,
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

/** Changes the slug and records a 308 redirect from the old one ([PRJ-14]). */
export async function changeSlug(context: ServiceContext, id: string, newSlug: string): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const txContext = withDb(context, tx as unknown as DbExecutor);
    const before = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(newSlug) || newSlug.length < 2 || newSlug.length > 80) {
      throw validationError('slug must be lowercase kebab-case (2-80 chars)', { slug: newSlug });
    }
    if (newSlug === before.slug) return before;
    await assertSlugFree(tx as unknown as DbExecutor, newSlug, id);
    const now = nowMs(txContext);
    await tx.update(projects).set({ slug: newSlug, updatedAt: now }).where(eq(projects.id, id));
    await tx.insert(projectSlugRedirects).values({
      id: createId(now),
      projectId: id,
      oldSlug: before.slug,
      newSlug,
      statusCode: 308,
      createdAt: now,
    });
    const after = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before,
      after,
      action: 'project.update',
      changeSummary: 'renamed slug ' + before.slug + ' -> ' + newSlug,
      metadata: { oldSlug: before.slug, newSlug },
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(before.slug), TAGS.projectSlug(newSlug)]);
    return after;
  });
}

/** Sets the featured flag ([PRJ-4]). */
export async function setFeatured(context: ServiceContext, id: string, featured: boolean): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const txContext = withDb(context, tx as unknown as DbExecutor);
    const before = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    await tx.update(projects).set({ featured, updatedAt: nowMs(txContext) }).where(eq(projects.id, id));
    const after = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before,
      after,
      action: 'project.feature',
      changeSummary: featured ? 'featured project' : 'unfeatured project',
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id)]);
    return after;
  });
}

/** Applies a legal visibility change ([PRJ-3]). */
export async function setVisibility(
  context: ServiceContext,
  id: string,
  visibility: ProjectVisibility,
): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const txContext = withDb(context, tx as unknown as DbExecutor);
    const before = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (!canTransitionVisibility(before.visibility, visibility)) {
      throw illegalTransition(before.visibility, visibility, PROJECT_VISIBILITY_TRANSITIONS[before.visibility]);
    }
    if (visibility === 'password_protected' && !before.passwordHash) {
      throw validationError('password_protected requires a password hash on the project', { id });
    }
    await tx.update(projects).set({ visibility, updatedAt: nowMs(txContext) }).where(eq(projects.id, id));
    const after = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before,
      after,
      action: 'project.visibility',
      changeSummary: 'visibility ' + before.visibility + ' -> ' + visibility,
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

/** Applies a legal status change ([PRJ-3]). */
export async function setStatus(context: ServiceContext, id: string, status: ProjectStatus): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const txContext = withDb(context, tx as unknown as DbExecutor);
    const before = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (!canTransitionStatus(before.status, status)) {
      throw illegalTransition(before.status, status, PROJECT_STATUS_TRANSITIONS[before.status]);
    }
    await tx.update(projects).set({ status, updatedAt: nowMs(txContext) }).where(eq(projects.id, id));
    const after = await getProjectById(tx as unknown as DbExecutor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before,
      after,
      action: 'project.status',
      changeSummary: 'status ' + before.status + ' -> ' + status,
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

/** Reorders projects in one transaction ([PRJ-4]). */
export async function reorderProjects(context: ServiceContext, input: unknown): Promise<number> {
  const data = parseInput(projectReorderSchema, input);
  return withTransaction(context.db, async (tx) => {
    const txContext = withDb(context, tx as unknown as DbExecutor);
    const now = nowMs(txContext);
    for (const entry of data.entries) {
      await tx.update(projects).set({ sortOrder: entry.sortOrder, updatedAt: now }).where(eq(projects.id, entry.id));
    }
    await recordAudit(tx as unknown as DbExecutor, txContext, {
      action: 'project.reorder',
      entityType: 'project',
      entityId: data.entries.map((entry) => entry.id).join(','),
      after: { entries: data.entries },
    });
    await invalidate(txContext, [TAGS.projectList]);
    return data.entries.length;
  });
}

/** Deep-clones a project, optionally with its docs, roadmap and releases ([PRJ-2]). */
export async function cloneProject(
  context: ServiceContext,
  id: string,
  input: unknown,
): Promise<{ project: ProjectRow; clonedDocs: number; clonedRoadmap: number; clonedReleases: number }> {
  const data = parseInput(projectCloneSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const source = await getProjectById(executor, id, { includeDeleted: true });
    if (!source) throw notFound('project', id);
    await assertSlugFree(executor, data.newSlug);
    const now = nowMs(txContext);
    const newId = createId(now);
    const sortOrder = await nextProjectSortOrder(executor);
    const cloneRow = { ...source, id: newId, slug: data.newSlug, name: data.newName, featured: false, publishedAt: null, scheduledFor: null, archivedAt: null, deletedAt: null, sortOrder, createdAt: now, updatedAt: now };
    await tx.insert(projects).values(cloneRow);
    let clonedDocs = 0;
    let clonedRoadmap = 0;
    let clonedReleases = 0;
    if (data.withDocs) {
      const docs = await executor.select().from(projectDocs).where(eq(projectDocs.projectId, id));
      for (const doc of docs) {
        await tx.insert(projectDocs).values({
          ...doc,
          id: createId(now + clonedDocs),
          projectId: newId,
          isPublished: false,
          tokenEstimate: estimateTokens(doc.bodyMarkdown),
          createdAt: now,
          updatedAt: now,
        });
        clonedDocs += 1;
      }
    }
    if (data.withRoadmap) {
      const items = await executor.select().from(projectRoadmapItems).where(eq(projectRoadmapItems.projectId, id));
      for (const item of items) {
        await tx.insert(projectRoadmapItems).values({ ...item, id: createId(now + clonedRoadmap + 100), projectId: newId, releaseId: null, createdAt: now, updatedAt: now });
        clonedRoadmap += 1;
      }
    }
    if (data.withReleases) {
      const releases = await executor.select().from(projectReleases).where(eq(projectReleases.projectId, id));
      for (const release of releases) {
        await tx.insert(projectReleases).values({ ...release, id: createId(now + clonedReleases + 200), projectId: newId, isPublished: false, createdAt: now, updatedAt: now });
        clonedReleases += 1;
      }
    }
    const created = await getProjectById(executor, newId, { includeDeleted: true });
    if (!created) throw notFound('project', newId);
    await commitProjectChange(txContext, {
      before: null,
      after: created,
      action: 'project.clone',
      changeSummary: 'cloned ' + source.slug + ' -> ' + data.newSlug,
      metadata: { sourceId: id, clonedDocs, clonedRoadmap, clonedReleases },
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(newId), TAGS.projectSlug(data.newSlug)]);
    return { project: created, clonedDocs, clonedRoadmap, clonedReleases };
  });
}

/**
 * Publishes a project ([PRJ-6]) in one transaction: status/visibility move, the
 * revision snapshot is written, the audit row lands and (when the slug changed in
 * the same call) a redirect is created. Nothing is published when any step fails.
 */
export async function publishProject(
  context: ServiceContext,
  id: string,
  options: { readonly slug?: string; readonly scheduledFor?: number | null } = {},
): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getProjectById(executor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (before.deletedAt !== null) throw conflict('cannot publish a soft-deleted project', { id });
    if (before.visibility === 'private') {
      throw validationError('a private project cannot be published; choose unlisted or public first', { id });
    }
    const now = nowMs(txContext);
    let slug = before.slug;
    if (options.slug && options.slug !== before.slug) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(options.slug)) {
        throw validationError('slug must be lowercase kebab-case', { slug: options.slug });
      }
      await assertSlugFree(executor, options.slug, id);
      slug = options.slug;
      await tx.insert(projectSlugRedirects).values({
        id: createId(now),
        projectId: id,
        oldSlug: before.slug,
        newSlug: slug,
        statusCode: 308,
        createdAt: now,
      });
    }
    await tx
      .update(projects)
      .set({
        slug,
        publishedAt: now,
        scheduledFor: options.scheduledFor ?? null,
        updatedAt: now,
      })
      .where(eq(projects.id, id));
    const after = await getProjectById(executor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before,
      after,
      action: 'project.publish',
      changeSummary: 'published project ' + after.slug,
      metadata: { oldSlug: before.slug, slug },
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(before.slug), TAGS.projectSlug(slug)]);
    return after;
  });
}

/** Clears `published_at` so the project is a draft again ([PRJ-6]). */
export async function unpublishProject(context: ServiceContext, id: string): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getProjectById(executor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    await tx.update(projects).set({ publishedAt: null, scheduledFor: null, updatedAt: nowMs(txContext) }).where(eq(projects.id, id));
    const after = await getProjectById(executor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, {
      before,
      after,
      action: 'project.unpublish',
      changeSummary: 'unpublished project ' + after.slug,
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

/** Archives a project ([PRJ-4]): hidden from listings but still readable. */
export async function archiveProject(context: ServiceContext, id: string): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getProjectById(executor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (!canTransitionStatus(before.status, 'archived')) {
      throw illegalTransition(before.status, 'archived', PROJECT_STATUS_TRANSITIONS[before.status]);
    }
    const now = nowMs(txContext);
    await tx.update(projects).set({ status: 'archived', archivedAt: now, updatedAt: now }).where(eq(projects.id, id));
    const after = await getProjectById(executor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, { before, after, action: 'project.archive', changeSummary: 'archived project ' + after.slug });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

/** Clears `archived_at` and moves the project back to `concept`/an explicit status. */
export async function unarchiveProject(
  context: ServiceContext,
  id: string,
  status: ProjectStatus = 'concept',
): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getProjectById(executor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (!canTransitionStatus(before.status, status)) {
      throw illegalTransition(before.status, status, PROJECT_STATUS_TRANSITIONS[before.status]);
    }
    const now = nowMs(txContext);
    await tx.update(projects).set({ status, archivedAt: null, updatedAt: now }).where(eq(projects.id, id));
    const after = await getProjectById(executor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, { before, after, action: 'project.restore', changeSummary: 'unarchived project ' + after.slug });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

/** Soft-deletes a project ([PRJ-2]): hidden everywhere, data retained. */
export async function softDeleteProject(context: ServiceContext, id: string): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getProjectById(executor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    const now = nowMs(txContext);
    await tx.update(projects).set({ deletedAt: now, publishedAt: null, updatedAt: now }).where(eq(projects.id, id));
    const after = await getProjectById(executor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, { before, after, action: 'project.soft_delete', changeSummary: 'soft-deleted project ' + after.slug });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

/** Restores a soft-deleted project ([PRJ-2]). */
export async function restoreProject(context: ServiceContext, id: string): Promise<ProjectRow> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getProjectById(executor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (before.deletedAt === null) throw conflict('project is not deleted', { id });
    const now = nowMs(txContext);
    await tx.update(projects).set({ deletedAt: null, updatedAt: now }).where(eq(projects.id, id));
    const after = await getProjectById(executor, id, { includeDeleted: true });
    if (!after) throw notFound('project', id);
    await commitProjectChange(txContext, { before, after, action: 'project.restore', changeSummary: 'restored project ' + after.slug });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(after.slug)]);
    return after;
  });
}

export interface PurgeSummary {
  readonly projects: number;
  readonly docs: number;
  readonly releases: number;
  readonly roadmapItems: number;
  readonly relationships: number;
  readonly revisions: number;
  readonly redirects: number;
}

/**
 * Permanently deletes a soft-deleted project and all of its children ([PRJ-2]).
 * Refuses to purge a live row so a mis-click cannot destroy production data; the
 * cascade itself is enforced by the schema's `ON DELETE CASCADE` foreign keys, and
 * the counts returned come from the rows read before the delete inside the tx.
 */
export async function purgeProject(context: ServiceContext, id: string): Promise<PurgeSummary> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await getProjectById(executor, id, { includeDeleted: true });
    if (!before) throw notFound('project', id);
    if (before.deletedAt === null) throw conflict('soft-delete the project before purging it', { id });
    const docs = await executor.select({ id: projectDocs.id }).from(projectDocs).where(eq(projectDocs.projectId, id));
    const releases = await executor.select({ id: projectReleases.id }).from(projectReleases).where(eq(projectReleases.projectId, id));
    const items = await executor.select({ id: projectRoadmapItems.id }).from(projectRoadmapItems).where(eq(projectRoadmapItems.projectId, id));
    const relationships = await executor
      .select({ id: projectRelationships.id })
      .from(projectRelationships)
      .where(or(eq(projectRelationships.sourceProjectId, id), eq(projectRelationships.targetProjectId, id)));
    const revisions = await executor.select({ id: projectRevisions.id }).from(projectRevisions).where(eq(projectRevisions.projectId, id));
    const redirects = await executor.select({ id: projectSlugRedirects.id }).from(projectSlugRedirects).where(eq(projectSlugRedirects.projectId, id));
    const audits = await executor
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(and(eq(auditLogs.entityType, 'project'), eq(auditLogs.entityId, id)));
    await tx.delete(projects).where(eq(projects.id, id));
    await recordAudit(executor, txContext, {
      action: 'project.purge',
      entityType: 'project',
      entityId: id,
      before: snapshotOf(before as unknown as Record<string, unknown>),
      after: null,
      metadata: { auditsBeforePurge: audits.length },
    });
    await invalidate(txContext, [TAGS.projectList, TAGS.project(id), TAGS.projectSlug(before.slug)]);
    return {
      projects: 1,
      docs: docs.length,
      releases: releases.length,
      roadmapItems: items.length,
      relationships: relationships.length,
      revisions: revisions.length,
      redirects: redirects.length,
    };
  });
}
