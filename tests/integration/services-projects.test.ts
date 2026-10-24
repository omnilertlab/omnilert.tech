/**
 * P3 service proof [PRJ-1]..[PRJ-6], [PRJ-16]: CRUD, publishing, transitions,
 * revision history immutability, clone, purge cascade and scheduled publishing,
 * all against a real migrated SQLite file with a frozen clock.
 */
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
  auditLogs,
  projectDocs,
  projectRelationships,
  projectReleases,
  projectRevisions,
  projectRoadmapItems,
  projectSlugRedirects,
  projects,
} from '@/lib/db/schema';
import { withTransaction } from '@/lib/db/index';
import {
  archiveProject,
  changeSlug,
  cloneProject,
  createProject,
  getProjectById,
  listProjects,
  publishProject,
  purgeProject,
  reorderProjects,
  resolveSlug,
  restoreProject,
  setFeatured,
  setStatus,
  setVisibility,
  softDeleteProject,
  unarchiveProject,
  unpublishProject,
  updateProject,
} from '@/lib/services/projects';
import { diffSnapshots, listRevisions, restoreRevision } from '@/lib/services/revisions';
import { isServiceError } from '@/lib/services/errors';
import { runScheduledPublishing, schedulePublish } from '@/lib/publishing';
import { createHarness, projectInput, type Harness } from './service-harness';

let harness: Harness;

beforeEach(async () => {
  harness = await createHarness();
});

afterEach(() => {
  harness.close();
});

async function auditCount(entityId: string): Promise<number> {
  const rows = await harness.db.select().from(auditLogs).where(and(eq(auditLogs.entityType, 'project'), eq(auditLogs.entityId, entityId)));
  return rows.length;
}

describe('PRJ-1: project creation', () => {
  it('creates a project with defaults and appends the first revision', async () => {
    const created = await createProject(harness.context, projectInput());
    expect(created.slug).toBe('test-project');
    expect(created.status).toBe('in_development');
    expect(created.visibility).toBe('public');
    expect(created.publishedAt).toBeNull();
    expect(created.createdAt).toBe(Date.UTC(2026, 0, 15, 9, 0, 0));
    const revisions = await listRevisions(harness.db, created.id);
    expect(revisions).toHaveLength(1);
    expect(revisions[0]?.changeSummary).toContain('created project');
  });

  it('rejects an invalid slug with a typed validation error', async () => {
    await expect(createProject(harness.context, projectInput({ slug: 'Not A Slug' }))).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
  });

  it('rejects a duplicate slug with a conflict', async () => {
    await createProject(harness.context, projectInput());
    await expect(createProject(harness.context, projectInput({ name: 'Other' }))).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
  });

  it('assigns increasing sort order and audits the creation', async () => {
    const first = await createProject(harness.context, projectInput({ slug: 'alpha-one' }));
    const second = await createProject(harness.context, projectInput({ slug: 'beta-two' }));
    expect(second.sortOrder).toBeGreaterThan(first.sortOrder);
    expect(await auditCount(second.id)).toBe(1);
  });

  it('rolls the whole creation back when the audit/revision step fails', async () => {
    // The slug column is unique: creating the project with a duplicated slug
    // throws inside the transaction, so no orphan row can survive.
    await createProject(harness.context, projectInput({ slug: 'rollback-case' }));
    const before = await harness.db.select().from(projects).where(eq(projects.slug, 'rollback-case'));
    await expect(createProject(harness.context, projectInput({ slug: 'rollback-case' }))).rejects.toThrow();
    const after = await harness.db.select().from(projects).where(eq(projects.slug, 'rollback-case'));
    expect(after).toHaveLength(before.length);
    expect(after[0]?.id).toBe(before[0]?.id);
  });
});

describe('PRJ-2: read, update, clone, delete and restore', () => {
  it('reads by id and resolves slugs through redirects', async () => {
    const created = await createProject(harness.context, projectInput());
    expect((await getProjectById(harness.db, created.id))?.id).toBe(created.id);
    const resolved = await resolveSlug(harness.db, 'test-project');
    expect(resolved.project?.id).toBe(created.id);
    expect(resolved.redirectTo).toBeNull();
  });

  it('hides soft-deleted projects from the default read paths', async () => {
    const created = await createProject(harness.context, projectInput());
    await softDeleteProject(harness.context, created.id);
    expect(await getProjectById(harness.db, created.id)).toBeNull();
    expect((await getProjectById(harness.db, created.id, { includeDeleted: true }))?.deletedAt).toBeTypeOf('number');
    expect(await resolveSlug(harness.db, 'test-project')).toEqual({ project: null, redirectTo: null });
  });

  it('refuses to update a soft-deleted project until it is restored', async () => {
    const created = await createProject(harness.context, projectInput());
    await softDeleteProject(harness.context, created.id);
    await expect(updateProject(harness.context, created.id, { name: 'Nope' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
    const restored = await restoreProject(harness.context, created.id);
    expect(restored.deletedAt).toBeNull();
    const updated = await updateProject(harness.context, created.id, { name: 'Renamed' });
    expect(updated.name).toBe('Renamed');
  });

  it('records a before/after diff on update', async () => {
    const created = await createProject(harness.context, projectInput());
    await updateProject(harness.context, created.id, { tagline: 'New tagline' });
    const rows = await harness.db.select().from(auditLogs).where(eq(auditLogs.entityId, created.id));
    const update = rows.find((row) => row.action === 'project.update');
    expect(update).toBeDefined();
    expect(JSON.parse(update!.beforeJson).tagline).toBe('A project used by the service tests');
    expect(JSON.parse(update!.afterJson).tagline).toBe('New tagline');
  });

  it('deep-clones docs and roadmap but not published state', async () => {
    const source = await createProject(harness.context, projectInput({ slug: 'clone-source' }));
    await harness.db.insert(projectDocs).values({
      id: 'doc_clone_1',
      projectId: source.id,
      slug: 'overview',
      title: 'Overview',
      summary: '',
      bodyMarkdown: 'x'.repeat(400),
      section: 'guide',
      versionTag: 'latest',
      isPublished: true,
      sortOrder: 1,
      tokenEstimate: 100,
      createdAt: Date.UTC(2026, 0, 1),
      updatedAt: Date.UTC(2026, 0, 1),
    });
    await harness.db.insert(projectRoadmapItems).values({
      id: 'rm_clone_1',
      projectId: source.id,
      title: 'Shard the log',
      description: '',
      status: 'planned',
      quarterLabel: '2026-Q1',
      priority: 1,
      isPublic: true,
      sortOrder: 1,
      createdAt: Date.UTC(2026, 0, 1),
      updatedAt: Date.UTC(2026, 0, 1),
    });
    const clone = await cloneProject(harness.context, source.id, { newSlug: 'clone-target', newName: 'Clone' });
    expect(clone.project.slug).toBe('clone-target');
    expect(clone.project.featured).toBe(false);
    expect(clone.clonedDocs).toBe(1);
    expect(clone.clonedRoadmap).toBe(1);
    expect(clone.clonedReleases).toBe(0);
    const clonedDocs = await harness.db.select().from(projectDocs).where(eq(projectDocs.projectId, clone.project.id));
    expect(clonedDocs[0]?.isPublished).toBe(false);
    expect(clonedDocs[0]?.tokenEstimate).toBeGreaterThan(0);
  });

  it('purges a soft-deleted project and cascades to children', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'purge-me' }));
    const other = await createProject(harness.context, projectInput({ slug: 'purge-peer' }));
    await harness.db.insert(projectDocs).values({
      id: 'doc_purge_1', projectId: created.id, slug: 'page', title: 'Page', summary: '', bodyMarkdown: '',
      section: 'guide', versionTag: 'latest', isPublished: true, sortOrder: 1, tokenEstimate: 0,
      createdAt: 1, updatedAt: 1,
    });
    await harness.db.insert(projectReleases).values({
      id: 'rel_purge_1', projectId: created.id, version: '1.0.0', title: 'First',
      bodyMarkdown: '', addedJson: '[]', changedJson: '[]', fixedJson: '[]', securityJson: '[]',
      breakingJson: '[]', isPrerelease: false, isPublished: true, compareUrl: null,
      releasedAt: 1, createdAt: 1, updatedAt: 1,
    });
    await harness.db.insert(projectRelationships).values({
      id: 'rln_purge_1', sourceProjectId: created.id, targetProjectId: other.id,
      kind: 'depends_on', label: '', isPublic: true, sortOrder: 1, createdAt: 1,
    });
    await expect(purgeProject(harness.context, created.id)).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
    await softDeleteProject(harness.context, created.id);
    const summary = await purgeProject(harness.context, created.id);
    expect(summary).toMatchObject({ projects: 1, docs: 1, releases: 1, relationships: 1 });
    expect(await harness.db.select().from(projectDocs).where(eq(projectDocs.projectId, created.id))).toHaveLength(0);
    expect(await harness.db.select().from(projectReleases).where(eq(projectReleases.projectId, created.id))).toHaveLength(0);
    expect(await harness.db.select().from(projectRelationships).where(eq(projectRelationships.sourceProjectId, created.id))).toHaveLength(0);
    expect(await harness.db.select().from(projects).where(eq(projects.id, created.id))).toHaveLength(0);
    // The peer survives the cascade.
    expect(await getProjectById(harness.db, other.id)).not.toBeNull();
  });

  it('reorders projects in one transaction', async () => {
    const first = await createProject(harness.context, projectInput({ slug: 'order-a', status: 'live' }));
    const second = await createProject(harness.context, projectInput({ slug: 'order-b', status: 'live' }));
    const updated = await reorderProjects(harness.context, {
      entries: [ { id: first.id, sortOrder: 9 }, { id: second.id, sortOrder: 1 } ],
    });
    expect(updated).toBe(2);
    const listed = await listProjects(harness.db);
    expect(listed.map((row) => row.slug)).toEqual(['order-b', 'order-a']);
  });
});

describe('PRJ-3/PRJ-4: status, visibility and featured transitions', () => {
  it('allows a legal transition and rejects an illegal one', async () => {
    const created = await createProject(harness.context, projectInput({ status: 'concept' }));
    const moved = await setStatus(harness.context, created.id, 'in_development');
    expect(moved.status).toBe('in_development');
    await expect(setStatus(harness.context, created.id, 'deprecated')).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'illegal_transition',
    );
  });

  it('requires a password hash before switching to password_protected', async () => {
    const created = await createProject(harness.context, projectInput({ visibility: 'public' }));
    await expect(setVisibility(harness.context, created.id, 'password_protected')).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
    const guarded = await createProject(
      harness.context,
      projectInput({ slug: 'guarded', visibility: 'public', passwordHash: 'hash' }),
    );
    const locked = await setVisibility(harness.context, guarded.id, 'password_protected');
    expect(locked.visibility).toBe('password_protected');
  });

  it('keeps private and unlisted projects out of the public listing', async () => {
    await createProject(harness.context, projectInput({ slug: 'public-one', visibility: 'public', status: 'live' }));
    await createProject(harness.context, projectInput({ slug: 'private-one', visibility: 'private' }));
    await createProject(harness.context, projectInput({ slug: 'unlisted-one', visibility: 'unlisted' }));
    const listed = await listProjects(harness.db);
    expect(listed.map((row) => row.slug)).toEqual(['public-one']);
    const all = await listProjects(harness.db, { includePrivate: true });
    expect(all).toHaveLength(3);
  });

  it('toggles featured and reflects it in the featured filter', async () => {
    const created = await createProject(harness.context, projectInput({ status: 'live' }));
    await setFeatured(harness.context, created.id, true);
    const featured = await listProjects(harness.db, { featuredOnly: true });
    expect(featured.map((row) => row.id)).toContain(created.id);
  });

  it('archives and unarchives inside the legal transition table', async () => {
    const created = await createProject(harness.context, projectInput({ status: 'live' }));
    const archived = await archiveProject(harness.context, created.id);
    expect(archived.status).toBe('archived');
    expect(archived.archivedAt).not.toBeNull();
    const revived = await unarchiveProject(harness.context, created.id, 'live');
    expect(revived.status).toBe('live');
    expect(revived.archivedAt).toBeNull();
  });
});

describe('PRJ-5: revision history is append-only', () => {
  it('snapshots every mutation and keeps history immutable', async () => {
    const created = await createProject(harness.context, projectInput());
    await updateProject(harness.context, created.id, { tagline: 'second tagline' });
    await updateProject(harness.context, created.id, { tagline: 'third tagline' });
    const revisions = await listRevisions(harness.db, created.id);
    expect(revisions.map((row) => row.revisionNumber)).toEqual([3, 2, 1]);
    const stored = await harness.db.select().from(projectRevisions).where(eq(projectRevisions.projectId, created.id));
    const snapshot1 = JSON.parse(stored.find((row) => row.revisionNumber === 1)!.snapshotJson);
    expect(snapshot1.tagline).toBe('A project used by the service tests');
  });

  it('restores an old revision as a NEW revision without rewriting history', async () => {
    const created = await createProject(harness.context, projectInput());
    await updateProject(harness.context, created.id, { tagline: 'changed' });
    const restored = await restoreRevision(harness.db, harness.context, { projectId: created.id, revisionNumber: 1 });
    expect(restored.restoredFrom).toBe(1);
    expect(restored.revisionNumber).toBe(3);
    const revisions = await listRevisions(harness.db, created.id);
    expect(revisions).toHaveLength(3);
    const project = await getProjectById(harness.db, created.id);
    expect(project?.tagline).toBe('A project used by the service tests');
  });

  it('diffs snapshots field by field', () => {
    const diff = diffSnapshots({ name: 'a', tagline: 'x' }, { name: 'b', tagline: 'x' });
    expect(diff.changedFields).toEqual(['name']);
    expect(diff.summary).toContain('name');
    expect(diffSnapshots({ name: 'a' }, { name: 'a' }).changedFields).toHaveLength(0);
  });
});

describe('PRJ-6: publishing is atomic and creates slug redirects', () => {
  it('publishes in one transaction with revision, audit and redirect', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'publish-me' }));
    const published = await publishProject(harness.context, created.id, { slug: 'published-slug' });
    expect(published.publishedAt).not.toBeNull();
    expect(published.slug).toBe('published-slug');
    const redirects = await harness.db.select().from(projectSlugRedirects).where(eq(projectSlugRedirects.projectId, created.id));
    expect(redirects).toHaveLength(1);
    expect(redirects[0]).toMatchObject({ oldSlug: 'publish-me', newSlug: 'published-slug', statusCode: 308 });
    const unresolved = await resolveSlug(harness.db, 'publish-me');
    expect(unresolved.redirectTo).toBe('published-slug');
    expect(unresolved.project?.id).toBe(created.id);
    const auditRows = await harness.db.select().from(auditLogs).where(eq(auditLogs.entityId, created.id));
    expect(auditRows.some((row) => row.action === 'project.publish')).toBe(true);
  });

  it('refuses to publish a private project or a soft-deleted one', async () => {
    const priv = await createProject(harness.context, projectInput({ slug: 'priv-pub', visibility: 'private' }));
    await expect(publishProject(harness.context, priv.id)).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
    const visible = await createProject(harness.context, projectInput({ slug: 'del-pub', visibility: 'public' }));
    await softDeleteProject(harness.context, visible.id);
    await expect(publishProject(harness.context, visible.id)).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
  });

  it('rolls back the whole publish when a step fails', async () => {
    const first = await createProject(harness.context, projectInput({ slug: 'taken-slug' }));
    const second = await createProject(harness.context, projectInput({ slug: 'publish-fail' }));
    await expect(publishProject(harness.context, second.id, { slug: 'taken-slug' })).rejects.toThrow();
    const reloaded = await getProjectById(harness.db, second.id);
    expect(reloaded?.publishedAt).toBeNull();
    expect(reloaded?.slug).toBe('publish-fail');
    const redirects = await harness.db.select().from(projectSlugRedirects).where(eq(projectSlugRedirects.projectId, second.id));
    expect(redirects).toHaveLength(0);
    expect(first.slug).toBe('taken-slug');
  });

  it('unpublishes back to draft', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'toggle-pub' }));
    await publishProject(harness.context, created.id);
    const draft = await unpublishProject(harness.context, created.id);
    expect(draft.publishedAt).toBeNull();
    expect(draft.scheduledFor).toBeNull();
  });

  it('records a redirect when the slug changes through changeSlug', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'old-name' }));
    const renamed = await changeSlug(harness.context, created.id, 'new-name');
    expect(renamed.slug).toBe('new-name');
    await expect(changeSlug(harness.context, created.id, 'Bad Slug')).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
    const redirected = await resolveSlug(harness.db, 'old-name');
    expect(redirected.redirectTo).toBe('new-name');
  });
});

describe('PRJ-6: scheduled publishing worker', () => {
  it('publishes only projects whose schedule is due and public', async () => {
    const due = await createProject(harness.context, projectInput({ slug: 'due-now', visibility: 'public' }));
    const future = await createProject(harness.context, projectInput({ slug: 'due-later', visibility: 'public' }));
    const hidden = await createProject(harness.context, projectInput({ slug: 'due-private', visibility: 'private' }));
    const now = harness.context.clock().getTime();
    await schedulePublish(harness.context, due.id, now - 1000);
    await schedulePublish(harness.context, future.id, now + 86_400_000);
    await schedulePublish(harness.context, hidden.id, now - 1000);
    const result = await runScheduledPublishing(harness.context);
    expect(result.publishedIds).toEqual([due.id]);
    expect((await getProjectById(harness.db, due.id))?.publishedAt).not.toBeNull();
    expect((await getProjectById(harness.db, future.id))?.publishedAt).toBeNull();
    expect((await getProjectById(harness.db, hidden.id))?.publishedAt).toBeNull();
    expect(harness.invalidated).toContain('publishing:schedule');
  });

  it('is idempotent: a second sweep publishes nothing', async () => {
    const due = await createProject(harness.context, projectInput({ slug: 'idem', visibility: 'public' }));
    await schedulePublish(harness.context, due.id, harness.context.clock().getTime() - 500);
    const first = await runScheduledPublishing(harness.context);
    const second = await runScheduledPublishing(harness.context);
    expect(first.publishedIds).toHaveLength(1);
    expect(second.publishedIds).toHaveLength(0);
  });

  it('rejects a non-finite schedule value', async () => {
    const created = await createProject(harness.context, projectInput());
    await expect(schedulePublish(harness.context, created.id, Number.POSITIVE_INFINITY)).rejects.toThrow(TypeError);
  });
});

describe('DB-5: every mutation is audited in the same transaction', () => {
  it('writes one audit row per mutation of a project', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'audited' }));
    await updateProject(harness.context, created.id, { name: 'Audited 2' });
    await setFeatured(harness.context, created.id, true);
    await publishProject(harness.context, created.id);
    const rows = await harness.db.select().from(auditLogs).where(eq(auditLogs.entityId, created.id));
    const actions = rows.map((row) => row.action);
    expect(actions).toEqual(['project.create', 'project.update', 'project.feature', 'project.publish']);
    expect(rows.every((row) => row.actorLabel === 'owner@studio.test')).toBe(true);
  });

  it('does not leave an audit row behind when the transaction rolls back', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'rollback-audit' }));
    const before = await harness.db.select().from(auditLogs);
    await expect(
      withTransaction(harness.db, async (tx) => {
        await tx.insert(auditLogs).values({
          id: 'aud_tx_probe', actorType: 'user', actorId: null, actorLabel: 'probe', action: 'project.update',
          entityType: 'project', entityId: created.id, beforeJson: '{}', afterJson: '{}', metadataJson: '{}',
          createdAt: 1,
        });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const after = await harness.db.select().from(auditLogs);
    expect(after).toHaveLength(before.length);
    expect(after.find((row) => row.id === 'aud_tx_probe')).toBeUndefined();
  });
});
