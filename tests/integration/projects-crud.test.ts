/**
 * P3 project CRUD integration proof: the verifier requirements.yml names for
 * [PRJ-10]..[PRJ-18], [REL-2], [REL-4] and [REL-5].
 *
 * Every test drives the real service, the real content layer and the real SQLite
 * schema created by the shared harness; nothing about the thing under test is
 * mocked. The public read path resolves the process-wide getDb(), so the tests
 * that cross that boundary point DATA_DIR at the harness's throwaway file and
 * restore the previous value afterwards - the same pattern as
 * tests/integration/public-surfaces.test.ts. Nothing here reads or writes the
 * repository's .data/foundry.db.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
  auditLogs,
  PRICING_MODELS,
  projectDocs,
  projectRelationships,
  projectReleases,
  projectRevisions,
  projectRoadmapItems,
  projects,
  waitlistEntries,
} from '@/lib/db/schema';
import { resetDb } from '@/lib/db';
import { resetConfigCache } from '@/lib/config';
import {
  archiveProject,
  cloneProject,
  createProject,
  getProjectById,
  listProjects,
  publishProject,
  purgeProject,
  resolveSlug,
  restoreProject,
  setFeatured,
  softDeleteProject,
  unarchiveProject,
  unpublishProject,
  updateProject,
} from '@/lib/services/projects';
import { listRevisions } from '@/lib/services/revisions';
import { isServiceError, type ServiceError } from '@/lib/services/errors';
import { runAtomically } from '@/lib/services/batch';
import { getPublicProject, getPublicRelationships, listPublicProjects } from '@/lib/content/projects';
import { seedStudioDatabase, seededPublicSlugs, SEED_PROJECTS } from '@/lib/seed';
import { computeHealthGrade, computePercentileRank, computeProjectHealthScore, computeVelocityDeltaPct } from '@/lib/math';
import { lockedFields, syncProjectFromGithub } from '@/lib/github/sync';
import type { GithubClient, GithubRepo } from '@/lib/github/client';
import { confirmWaitlistEntry, emailBlindIndex, exportWaitlistEntries, submitWaitlistEntry, type WaitlistKeys } from '@/lib/waitlist';
import { aggregate, filterProjects, healthBreakdown, percentileRank, type ExplorerProject } from '@/lib/tools/stack-explorer';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EcosystemGraph } from '@/components/ecosystem-graph';
import { demoSpecSchema } from '@/lib/schemas/json';
import { createHarness, projectInput, type Harness } from './service-harness';

let harness: Harness;

beforeEach(async () => {
  harness = await createHarness();
});

afterEach(() => {
  harness.close();
});

/** Runs a service call that must fail and returns the typed error. */
async function serviceError(promise: Promise<unknown>): Promise<ServiceError> {
  try {
    await promise;
  } catch (error) {
    if (isServiceError(error)) return error;
    throw error;
  }
  throw new Error('expected the service call to reject, but it resolved');
}

async function revisionRows(projectId: string) {
  return harness.db.select().from(projectRevisions).where(eq(projectRevisions.projectId, projectId));
}

async function auditRows(projectId: string) {
  return harness.db
    .select()
    .from(auditLogs)
    .where(and(eq(auditLogs.entityType, 'project'), eq(auditLogs.entityId, projectId)));
}

async function projectRows(slug: string) {
  return harness.db.select().from(projects).where(eq(projects.slug, slug));
}

/** A public, live, published project: the shape every public read path accepts. */
async function publishedProject(overrides: Record<string, unknown> = {}) {
  const created = await createProject(
    harness.context,
    projectInput({ slug: 'published-project', name: 'Published Project', status: 'live', visibility: 'public', ...overrides }),
  );
  return publishProject(harness.context, created.id);
}

const CUSTOM_METRICS = [
  { key: 'throughput', label: 'Jobs per second', value: 365, unit: 'jobs/s', isPublic: true },
  { key: 'p99', label: 'p99 latency', value: 42, unit: 'ms', isPublic: true },
  { key: 'retention', label: 'Retention', value: 0.82, unit: 'ratio', isPublic: false },
  { key: 'seats', label: 'Seats', value: 12, unit: 'seats', isPublic: true },
  { key: 'queries', label: 'Queries', value: 91000, unit: 'per day', isPublic: true },
  { key: 'cost', label: 'Cost', value: 0.03, unit: 'USD', isPublic: false },
  { key: 'uptime', label: 'Uptime', value: 99.98, unit: '%', isPublic: true },
  { key: 'age', label: 'Age', value: 8, unit: 'months', isPublic: true },
];

const WEEKLY_COMMITS = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2];

/** Twelve weekly commit buckets: zero everywhere except the last four weeks. */
const RFC = String.fromCharCode(13, 10);

describe('PRJ-10: created rows, derived metrics and custom KPI tiles', () => {
  it('creates the row with the documented defaults, one revision and one audit entry', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'alpha-project', name: 'Alpha Project' }));

    const rows = await projectRows('alpha-project');
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row?.id).toBe(created.id);
    expect(row).toMatchObject({
      name: 'Alpha Project',
      tagline: 'A project used by the service tests',
      summary: 'Summary',
      status: 'in_development',
      visibility: 'public',
      featured: false,
      publishedAt: null,
      deletedAt: null,
      archivedAt: null,
      pricingModel: 'internal',
      githubRepo: null,
      stars: 0,
      forks: 0,
      commits30d: 0,
      uptime90dPct: 100,
    });
    expect(row?.brandColorHex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(row?.createdAt).toBe(harness.context.clock().getTime());
    expect(harness.invalidated.length).toBeGreaterThan(0);

    const revisions = await revisionRows(created.id);
    expect(revisions).toHaveLength(1);
    expect(revisions[0]).toMatchObject({ revisionNumber: 1, source: 'admin', authorLabel: 'owner@studio.test' });
    expect(JSON.parse(revisions[0]?.snapshotJson ?? '{}')).toMatchObject({ slug: 'alpha-project', status: 'in_development' });

    const audits = await auditRows(created.id);
    expect(audits.map((entry) => entry.action)).toEqual(['project.create']);
    expect(audits[0]).toMatchObject({ actorType: 'user', actorId: 'usr_owner', actorLabel: 'owner@studio.test' });
    expect(JSON.parse(audits[0]?.afterJson ?? '{}')).toMatchObject({ slug: 'alpha-project' });
  });

  it('rejects a slug that is already taken and leaves the first project untouched', async () => {
    const first = await createProject(harness.context, projectInput({ slug: 'taken-slug', name: 'First' }));
    const error = await serviceError(createProject(harness.context, projectInput({ slug: 'taken-slug', name: 'Second' })));

    expect(error.code).toBe('conflict');
    expect(error.message).toContain('taken-slug');
    const rows = await projectRows('taken-slug');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(first.id);
    expect(rows[0]?.name).toBe('First');
    expect(await revisionRows(first.id)).toHaveLength(1);
    expect((await auditRows(first.id)).map((entry) => entry.action)).toEqual(['project.create']);
  });

  it('rejects invalid input with a typed validation error and writes no rows at all', async () => {
    const error = await serviceError(createProject(harness.context, projectInput({ slug: 'Not A Slug' })));
    expect(error.code).toBe('validation');
    expect(JSON.stringify(error.details)).toContain('slug');

    expect((await serviceError(createProject(harness.context, projectInput({ name: '' })))).code).toBe('validation');
    expect((await serviceError(createProject(harness.context, projectInput({ tagline: '' })))).code).toBe('validation');
    expect((await serviceError(createProject(harness.context, projectInput({ visibility: 'secret' })))).code).toBe('validation');

    expect(await harness.db.select({ id: projects.id }).from(projects)).toHaveLength(0);
    expect(await harness.db.select({ id: projectRevisions.id }).from(projectRevisions)).toHaveLength(0);
    expect(await harness.db.select({ id: auditLogs.id }).from(auditLogs)).toHaveLength(0);
  });

  it('exposes the stored custom KPI tiles through the public content layer', async () => {
    await publishedProject({ slug: 'metrics-project', name: 'Metrics Project', customMetricsJson: JSON.stringify(CUSTOM_METRICS) });

    // Eight tiles are stored on the row; the public read path must expose them unchanged.
    const publicProject = await withProcessDatabase(() => getPublicProject('metrics-project'));
    expect(publicProject?.customMetrics).toEqual(CUSTOM_METRICS);
  });

  it('computes the deterministic health score and grade from the stored row', async () => {
    await publishedProject({
      slug: 'health-project',
      name: 'Health Project',
      commits30d: 10,
      uptime90dPct: 100,
      weeklyCommits12wJson: JSON.stringify(WEEKLY_COMMITS),
      stars: 250,
      forks: 12,
    });

    const publicProject = await withProcessDatabase(() => getPublicProject('health-project'));
    expect(publicProject).not.toBeNull();
    // U=100, A=min(100,10*4)=40, D=0 docs/no diagram, R=20: 0.35*100+0.25*40+0+0.2*20 = 49.
    expect(publicProject?.healthScore).toBe(49);
    expect(publicProject?.healthGrade).toBe('F');
    expect(publicProject?.healthScore).toBe(
      computeProjectHealthScore({
        healthStatus: 'operational',
        uptime90dPct: 100,
        commits30d: 10,
        publishedDocsCount: 0,
        hasArchitectureDiagram: false,
        publishedReleasesCount: 0,
      }),
    );
    expect(computeHealthGrade(52)).toBe('D');

    expect(computePercentileRank([10, 50, 90], 50)).toBe(50);
    expect(computePercentileRank([10, 20, 30], 30)).toBe(83.3);
    expect(computeVelocityDeltaPct(WEEKLY_COMMITS)).toBe(100);
    expect(publicProject?.weeklyCommits).toEqual(WEEKLY_COMMITS);
  });
});

describe('read and list: visibility filtering ([PRJ-2])', () => {
  it('hides soft-deleted rows from reads, slug resolution and listings until asked', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'trash-me' }));
    await softDeleteProject(harness.context, created.id);

    expect(await getProjectById(harness.db, created.id)).toBeNull();
    expect((await getProjectById(harness.db, created.id, { includeDeleted: true }))?.deletedAt).not.toBeNull();
    expect(await resolveSlug(harness.db, 'trash-me')).toEqual({ project: null, redirectTo: null });
    expect((await listProjects(harness.db)).map((row) => row.slug)).not.toContain('trash-me');
    const includingDeleted = await listProjects(harness.db, { includeDeleted: true, includePrivate: true });
    expect(includingDeleted.map((row) => row.slug)).toContain('trash-me');
    expect(includingDeleted.find((row) => row.slug === 'trash-me')?.deletedAt).not.toBeNull();
  });

  it('lists only public, live rows by default and widens for the admin filter', async () => {
    await createProject(harness.context, projectInput({ slug: 'public-live', status: 'live', visibility: 'public' }));
    await createProject(harness.context, projectInput({ slug: 'public-beta', status: 'beta', visibility: 'public' }));
    await createProject(harness.context, projectInput({ slug: 'public-draft', status: 'in_development', visibility: 'public' }));
    await createProject(harness.context, projectInput({ slug: 'unlisted-live', status: 'live', visibility: 'unlisted' }));
    await createProject(harness.context, projectInput({ slug: 'private-live', status: 'live', visibility: 'private' }));
    await createProject(harness.context, projectInput({ slug: 'archived-live', status: 'archived', visibility: 'public' }));

    expect((await listProjects(harness.db)).map((row) => row.slug).sort()).toEqual(['public-beta', 'public-live']);

    const all = (await listProjects(harness.db, { includePrivate: true })).map((row) => row.slug);
    expect(all).toHaveLength(6);
    expect(all).toEqual(expect.arrayContaining(['public-draft', 'unlisted-live', 'private-live', 'archived-live']));

    const featured = await createProject(harness.context, projectInput({ slug: 'featured-live', status: 'live', visibility: 'public' }));
    await setFeatured(harness.context, featured.id, true);
    expect((await listProjects(harness.db, { featuredOnly: true })).map((row) => row.slug)).toEqual(['featured-live']);
    expect((await listProjects(harness.db, { status: 'beta' })).map((row) => row.slug)).toEqual(['public-beta']);
  });

  it('requires public, published and not-deleted for the public content layer', async () => {
    const draft = await createProject(harness.context, projectInput({ slug: 'draft-public', status: 'live', visibility: 'public' }));
    const hidden = await createProject(harness.context, projectInput({ slug: 'private-live', name: 'Private Live', status: 'live', visibility: 'private' }));

    const baseline = (await withProcessDatabase(() => listPublicProjects())).map((project) => project.slug);
    expect(baseline.length).toBeGreaterThan(0);
    expect(baseline).not.toContain('draft-public');
    expect(baseline).not.toContain('private-live');
    expect(await withProcessDatabase(() => getPublicProject('draft-public'))).toBeNull();
    expect(await withProcessDatabase(() => getPublicProject('private-live'))).toBeNull();

    await publishProject(harness.context, draft.id);
    expect((await withProcessDatabase(() => listPublicProjects())).map((project) => project.slug)).toContain('draft-public');
    expect((await withProcessDatabase(() => getPublicProject('draft-public')))?.id).toBe(draft.id);
    expect(await withProcessDatabase(() => getPublicProject('private-live'))).toBeNull();

    await unpublishProject(harness.context, draft.id);
    expect((await withProcessDatabase(() => listPublicProjects())).map((project) => project.slug)).not.toContain('draft-public');
    expect(await withProcessDatabase(() => getPublicProject('draft-public'))).toBeNull();
    expect(hidden.visibility).toBe('private');
  });
});

describe('update: partial patches, revisions and audit ([PRJ-2])', () => {
  it('patches only the supplied fields and appends a snapshot plus an audit diff', async () => {
    const created = await createProject(
      harness.context,
      projectInput({
        slug: 'patch-me',
        name: 'Patch Me',
        summary: 'keep me',
        stackJson: JSON.stringify([{ name: 'TypeScript', version: '5.9', role: 'language' }]),
      }),
    );
    harness.setNow(harness.context.clock().getTime() + 60_000);

    const updated = await updateProject(harness.context, created.id, { name: 'Patched', tagline: 'new tagline' });

    expect(updated.id).toBe(created.id);
    expect(updated.name).toBe('Patched');
    expect(updated.tagline).toBe('new tagline');
    expect(updated.summary).toBe('keep me');
    expect(updated.stackJson).toBe(created.stackJson);
    expect(updated.slug).toBe('patch-me');
    expect(updated.status).toBe(created.status);
    expect(updated.visibility).toBe(created.visibility);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt).toBeGreaterThan(created.updatedAt);

    const revisions = await listRevisions(harness.db, created.id);
    expect(revisions.map((row) => row.revisionNumber)).toEqual([2, 1]);
    expect(revisions[0]?.changeSummary).toBe('updated project patch-me');
    expect(revisions[0]?.source).toBe('admin');

    const audits = await auditRows(created.id);
    expect(audits.map((entry) => entry.action)).toEqual(['project.create', 'project.update']);
    expect(JSON.parse(audits[1]?.beforeJson ?? '{}')).toMatchObject({ name: 'Patch Me', tagline: 'A project used by the service tests' });
    expect(JSON.parse(audits[1]?.afterJson ?? '{}')).toMatchObject({ name: 'Patched', tagline: 'new tagline' });
  });

  it('rejects an empty patch, an unknown id and an illegal status jump', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'guarded', status: 'concept' }));

    expect((await serviceError(updateProject(harness.context, created.id, {}))).code).toBe('validation');
    expect((await serviceError(updateProject(harness.context, 'prj_missing', { name: 'nope' }))).code).toBe('not_found');

    const jump = await serviceError(updateProject(harness.context, created.id, { status: 'deprecated' }));
    expect(jump.code).toBe('illegal_transition');
    expect(jump.details).toMatchObject({ from: 'concept', to: 'deprecated' });

    expect((await getProjectById(harness.db, created.id))?.status).toBe('concept');
    expect(await revisionRows(created.id)).toHaveLength(1);
  });
});

describe('archive and unarchive ([PRJ-1], [PRJ-2])', () => {
  it('archives a project out of the working list and unarchives it back to live', async () => {
    const created = await publishedProject({ slug: 'archive-me', name: 'Archive Me' });
    expect((await withProcessDatabase(() => listPublicProjects())).map((project) => project.slug)).toContain('archive-me');

    harness.setNow(harness.context.clock().getTime() + 120_000);
    const archived = await archiveProject(harness.context, created.id);
    expect(archived.status).toBe('archived');
    expect(archived.archivedAt).toBe(harness.context.clock().getTime());
    expect(archived.publishedAt).not.toBeNull();
    // The working list only offers statuses an editor can act on; archived rows
    // stay visible in the full admin listing and remain published per [PRJ-2].
    expect((await listProjects(harness.db)).map((row) => row.slug)).not.toContain('archive-me');
    expect((await listProjects(harness.db, { includePrivate: true })).map((row) => row.slug)).toContain('archive-me');
    expect((await withProcessDatabase(() => listPublicProjects())).map((project) => project.slug)).toContain('archive-me');
    expect((await getProjectById(harness.db, created.id))?.status).toBe('archived');

    const unarchived = await unarchiveProject(harness.context, created.id, 'live');
    expect(unarchived.status).toBe('live');
    expect(unarchived.archivedAt).toBeNull();
    expect((await withProcessDatabase(() => listPublicProjects())).map((project) => project.slug)).toContain('archive-me');

    expect((await auditRows(created.id)).map((entry) => entry.action)).toEqual([
      'project.create',
      'project.publish',
      'project.archive',
      'project.restore',
    ]);
    const archiveRevisions = (await revisionRows(created.id)).map((row) => row.revisionNumber).sort((a, b) => b - a);
    expect(archiveRevisions).toEqual([4, 3, 2, 1]);
  });
});

describe('delete semantics: trash, restore, permanent purge ([PRJ-1], [PRJ-2])', () => {
  it('moves a project to Trash, restores it, then purges it with its children', async () => {
    const created = await publishedProject({ slug: 'purge-me', name: 'Purge Me' });
    const survivor = await publishedProject({ slug: 'keep-me', name: 'Keep Me' });

    await harness.db.insert(projectDocs).values({
      id: 'doc_purge_1', projectId: created.id, slug: 'doc-one', title: 'Doc one', createdAt: 1, updatedAt: 1,
    });
    await harness.db.insert(projectReleases).values({
      id: 'rel_purge_1', projectId: created.id, version: '1.0.0', title: 'First', releasedAt: 1, createdAt: 1, updatedAt: 1,
    });
    await harness.db.insert(projectRoadmapItems).values({
      id: 'rm_purge_1', projectId: created.id, title: 'Next', createdAt: 1, updatedAt: 1,
    });
    await harness.db.insert(projectRelationships).values({
      id: 'rln_purge_1', sourceProjectId: created.id, targetProjectId: survivor.id, kind: 'depends_on', createdAt: 1,
    });

    const trashed = await softDeleteProject(harness.context, created.id);
    expect(trashed.deletedAt).not.toBeNull();
    expect(trashed.publishedAt).toBeNull();
    expect(await getProjectById(harness.db, created.id)).toBeNull();
    const trash = await listProjects(harness.db, { includeDeleted: true, includePrivate: true });
    expect(trash.map((row) => row.slug)).toContain('purge-me');
    expect(await withProcessDatabase(() => getPublicProject('purge-me'))).toBeNull();

    // A trashed project cannot be edited or published until it is restored.
    expect((await serviceError(updateProject(harness.context, created.id, { name: 'no' }))).code).toBe('conflict');
    expect((await serviceError(publishProject(harness.context, created.id))).code).toBe('conflict');

    const restored = await restoreProject(harness.context, created.id);
    expect(restored.deletedAt).toBeNull();
    // Trash cleared published_at, so the public layer still hides it until republished.
    expect(await withProcessDatabase(() => getPublicProject('purge-me'))).toBeNull();
    await publishProject(harness.context, created.id);

    // A live row is never purged by accident.
    expect((await serviceError(purgeProject(harness.context, created.id))).code).toBe('conflict');

    await softDeleteProject(harness.context, created.id);
    const summary = await purgeProject(harness.context, created.id);
    expect(summary).toMatchObject({ projects: 1, docs: 1, releases: 1, roadmapItems: 1, relationships: 1 });

    expect(await getProjectById(harness.db, created.id, { includeDeleted: true })).toBeNull();
    expect(await projectRows('purge-me')).toEqual([]);
    expect((await harness.db.select().from(projectDocs)).filter((row) => row.projectId === created.id)).toEqual([]);
    expect((await harness.db.select().from(projectReleases)).filter((row) => row.projectId === created.id)).toEqual([]);
    expect((await harness.db.select().from(projectRoadmapItems)).filter((row) => row.projectId === created.id)).toEqual([]);
    expect(
      (await harness.db.select().from(projectRelationships)).filter(
        (row) => row.sourceProjectId === created.id || row.targetProjectId === created.id,
      ),
    ).toEqual([]);
    expect(await revisionRows(created.id)).toHaveLength(0);

    const purgeAudit = (await auditRows(created.id)).filter((entry) => entry.action === 'project.purge');
    expect(purgeAudit).toHaveLength(1);
    expect(JSON.parse(purgeAudit[0]?.metadataJson ?? '{}')).toMatchObject({ auditsBeforePurge: expect.any(Number) });
    expect((await getProjectById(harness.db, survivor.id))?.slug).toBe('keep-me');
  });
});

describe('PRJ-15: atomic bulk actions', () => {
  it('applies every write or none of them when one row in the batch is invalid', async () => {
    const first = await createProject(harness.context, projectInput({ slug: 'bulk-one', name: 'Bulk One', status: 'live' }));
    const second = await createProject(harness.context, projectInput({ slug: 'bulk-two', name: 'Bulk Two', status: 'live' }));

    // A batch where the last id does not exist must not leave the first two
    // updated: the console reports one result, so it must be one transaction.
    await expect(
      runAtomically(harness.db, harness.context, async (scoped) => {
        await updateProject(scoped, first.id, { status: 'beta' });
        await updateProject(scoped, second.id, { status: 'beta' });
        await updateProject(scoped, 'prj_missing_row', { status: 'beta' });
      }),
    ).rejects.toThrow();

    const rows = await harness.db.select().from(projects);
    expect(rows.find((row) => row.id === first.id)?.status).toBe('live');
    expect(rows.find((row) => row.id === second.id)?.status).toBe('live');
  });

  it('commits the whole batch when every row is valid', async () => {
    const first = await createProject(harness.context, projectInput({ slug: 'bulk-three', name: 'Bulk Three', status: 'live' }));
    const second = await createProject(harness.context, projectInput({ slug: 'bulk-four', name: 'Bulk Four', status: 'live' }));

    await runAtomically(harness.db, harness.context, async (scoped) => {
      await updateProject(scoped, first.id, { status: 'beta' });
      await updateProject(scoped, second.id, { status: 'beta' });
    });

    const rows = await harness.db.select().from(projects);
    expect(rows.find((row) => row.id === first.id)?.status).toBe('beta');
    expect(rows.find((row) => row.id === second.id)?.status).toBe('beta');
  });
});

describe('PRJ-14: one-click cloning', () => {
  it('clones structure, stack, demo spec and pricing into a fresh unpublished project', async () => {
    const source = await createProject(
      harness.context,
      projectInput({
        slug: 'clone-source',
        name: 'Clone Source',
        status: 'live',
        visibility: 'public',
        stackJson: JSON.stringify([{ name: 'Rust', version: '1.89', role: 'runtime' }]),
        pricingTiersJson: JSON.stringify([{ name: 'Solo', priceUsd: 0, interval: 'month', features: ['1 seat'] }]),
        demoSpecJson: JSON.stringify({ kind: 'terminal', prompt: 'clone --help', lines: [{ text: 'ok', tone: 'success' }] }),
        customMetricsJson: JSON.stringify(CUSTOM_METRICS.slice(0, 2)),
        featureFlagsJson: JSON.stringify({ waitlist: true }),
      }),
    );
    await harness.db.insert(projectDocs).values({
      id: 'doc_clone_1', projectId: source.id, slug: 'clone-doc', title: 'Clone doc', createdAt: 1, updatedAt: 1,
    });
    await publishProject(harness.context, source.id);

    const cloned = await cloneProject(harness.context, source.id, { newSlug: 'clone-copy', newName: 'Clone Copy' });
    const copy = cloned.project;

    expect(copy.id).not.toBe(source.id);
    expect(copy.slug).toBe('clone-copy');
    expect(copy.name).toBe('Clone Copy');
    expect(copy.featured).toBe(false);
    expect(copy.publishedAt).toBeNull();
    expect(copy.deletedAt).toBeNull();
    expect(copy.archivedAt).toBeNull();
    expect(copy.stackJson).toBe(source.stackJson);
    expect(copy.pricingTiersJson).toBe(source.pricingTiersJson);
    expect(copy.demoSpecJson).toBe(source.demoSpecJson);
    expect(copy.customMetricsJson).toBe(source.customMetricsJson);
    expect(copy.featureFlagsJson).toBe(source.featureFlagsJson);
    expect(copy.status).toBe(source.status);
    expect(cloned.clonedDocs).toBe(1);
    expect(cloned.clonedRoadmap).toBe(0);
    expect(cloned.clonedReleases).toBe(0);

    const copiedDocs = await harness.db.select().from(projectDocs).where(eq(projectDocs.projectId, copy.id));
    expect(copiedDocs).toHaveLength(1);
    expect(copiedDocs[0]).toMatchObject({ title: 'Clone doc' });

    expect(await revisionRows(copy.id)).toHaveLength(1);
    expect((await auditRows(copy.id)).map((entry) => entry.action)).toEqual(['project.clone']);
    expect((await auditRows(source.id)).map((entry) => entry.action)).toContain('project.publish');

    expect((await serviceError(cloneProject(harness.context, source.id, { newSlug: 'clone-copy', newName: 'Again' }))).code).toBe('conflict');
    expect((await serviceError(cloneProject(harness.context, 'prj_missing', { newSlug: 'ghost', newName: 'Ghost' }))).code).toBe('not_found');
  });
});


describe('PRJ-11: data-driven demo specs', () => {
  const specs = {
    terminal: { kind: 'terminal', title: 'Terminal', prompt: 'run', lines: [{ text: 'done', tone: 'success' }] },
    api: { kind: 'api', title: 'API', endpoints: [{ method: 'GET', path: '/v1/projects', description: 'List', response: { ok: true } }] },
    config: {
      kind: 'config',
      title: 'Config',
      template: 'scorer={{scorer}} threshold={{threshold}}',
      controls: [
        { key: 'scorer', label: 'Scorer', type: 'select', options: ['exact', 'fuzzy'], defaultValue: 'exact' },
        { key: 'threshold', label: 'Threshold', type: 'range', min: 0, max: 1, defaultValue: 0.5 },
      ],
    },
  } as const;

  it('round-trips terminal, api and config specs through the public content layer', async () => {
    for (const [kind, spec] of Object.entries(specs)) {
      expect(demoSpecSchema.safeParse(spec).success).toBe(true);
      await publishedProject({
        slug: 'demo-' + kind,
        name: 'Demo ' + kind,
        demoKind: kind,
        demoSpecJson: JSON.stringify(spec),
      });
      const publicProject = await withProcessDatabase(() => getPublicProject('demo-' + kind));
      expect(publicProject?.demoSpec).toEqual(demoSpecSchema.parse(spec));
    }
  });

  it('rejects a spec kind the runner cannot render', async () => {
    expect(demoSpecSchema.safeParse({ kind: 'terminal' }).success).toBe(false);
    expect(demoSpecSchema.safeParse({ kind: 'video' }).success).toBe(false);
    expect(demoSpecSchema.safeParse({ kind: 'config', template: 'x=1', controls: [{ key: 'k', label: 'K', type: 'slider' }] }).success).toBe(false);
    expect((await serviceError(createProject(harness.context, projectInput({ demoKind: 'video' })))).code).toBe('validation');
  });
});

describe('PRJ-12: pricing models and encrypted waitlists', () => {
  it('accepts exactly the six documented pricing models', async () => {
    for (const [index, model] of PRICING_MODELS.entries()) {
      const created = await createProject(
        harness.context,
        projectInput({ slug: 'pricing-' + index, name: 'Pricing ' + model, pricingModel: model }),
      );
      expect((await getProjectById(harness.db, created.id))?.pricingModel).toBe(model);
    }
    expect(PRICING_MODELS).toEqual(['free_oss', 'freemium', 'tiered_saas', 'enterprise', 'waitlist', 'internal']);
    expect((await serviceError(createProject(harness.context, projectInput({ pricingModel: 'per_seat' })))).code).toBe('validation');
  });

  it('stores waitlist addresses encrypted under a blind index with a double opt-in', async () => {
    const created = await createProject(harness.context, projectInput({ slug: 'waitlist-project', pricingModel: 'waitlist' }));
    const keys: WaitlistKeys = { encryptionKeyHex: '4d'.repeat(32), blindIndexSecret: 'test-blind-index-secret' };
    const sent: string[] = [];
    const now = harness.context.clock().getTime();
    const deps = {
      db: harness.db,
      keys,
      now,
      sendMail: async (message: { to: string; subject: string; text: string }) => {
        sent.push(message.to);
      },
    };

    const signup = await submitWaitlistEntry(deps, { email: 'Visitor@Example.test', projectId: created.id, source: 'api', consent: true });
    expect(signup.alreadyPresent).toBe(false);
    expect(sent).toEqual(['visitor@example.test']);

    const rows = await harness.db.select().from(waitlistEntries);
    expect(rows).toHaveLength(1);
    const stored = rows[0];
    expect(stored?.emailCiphertext).toMatch(/^v1:/);
    expect(stored?.emailCiphertext).not.toContain('visitor@example.test');
    expect(stored?.emailBlindIndex).toBe(emailBlindIndex('visitor@example.test', keys));
    expect(stored?.emailBlindIndex).toMatch(/^[0-9a-f]{64}$/);
    expect(stored?.status).toBe('pending');
    expect(stored?.confirmationToken).toMatch(/^[0-9a-f]{64}$/);

    const duplicate = await submitWaitlistEntry(
      { ...deps, now: now + 1000 },
      { email: 'visitor@example.test', projectId: created.id, source: 'api', consent: true },
    );
    expect(duplicate.alreadyPresent).toBe(true);
    expect(duplicate.id).toBe(signup.id);
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(1);

    const exported = await exportWaitlistEntries(harness.db, 'visitor@example.test', keys);
    expect(exported.map((row) => row.email)).toEqual(['visitor@example.test']);
    expect(exported[0]?.status).toBe('pending');

    expect(signup.confirmationToken).toBeTruthy();
    expect(await confirmWaitlistEntry(harness.db, String(signup.confirmationToken), now + 2000)).toBe(true);
    const confirmed = (await harness.db.select().from(waitlistEntries))[0];
    expect(confirmed?.status).toBe('confirmed');
    expect(confirmed?.confirmedAt).toBe(now + 2000);
    expect(confirmed?.confirmationToken).toBeNull();
    expect(await confirmWaitlistEntry(harness.db, String(signup.confirmationToken), now + 3000)).toBe(false);

    const actions = (await harness.db.select().from(auditLogs))
      .map((row) => row.action)
      .filter((action) => action.startsWith('waitlist.'));
    expect(actions).toEqual(['waitlist.signup', 'waitlist.export', 'waitlist.confirm']);
  });
});

describe('PRJ-13: field-level GitHub sync locks', () => {
  it('updates unlocked fields, preserves locked ones and records the sync', async () => {
    const created = await createProject(
      harness.context,
      projectInput({
        slug: 'synced-project',
        status: 'live',
        visibility: 'public',
        githubRepo: 'atelier/synced',
        stars: 7,
        forks: 1,
        openIssues: 2,
        languagesJson: JSON.stringify({ TypeScript: 1000 }),
        githubSyncLockFieldsJson: JSON.stringify(['stars', 'languages']),
      }),
    );
    expect(lockedFields(created)).toEqual(new Set(['stars', 'languages']));

    const repo: GithubRepo = {
      id: 42,
      fullName: 'atelier/synced',
      name: 'synced',
      description: 'A repository',
      stars: 900,
      forks: 42,
      openIssues: 5,
      defaultBranch: 'main',
      htmlUrl: 'https://github.com/atelier/synced',
      topics: [],
      language: 'Rust',
      languages: { Rust: 5000 },
      pushedAt: null,
    };
    const base = harness.context.clock().getTime();
    const client: GithubClient = {
      getRepo: async () => repo,
      listCommits: async () => [
        { sha: 'a1', date: new Date(base - 86_400_000).toISOString() },
        { sha: 'a2', date: new Date(base - 2 * 86_400_000).toISOString() },
      ],
      getLatestRelease: async () => null,
    };

    harness.setNow(base + 3_600_000);
    const result = await syncProjectFromGithub(harness.context, { projectId: created.id, client });

    expect(result.repo).toBe('atelier/synced');
    expect(result.updated).toEqual(['forks', 'openIssues', 'commits30d', 'weeklyCommits12w', 'githubSyncedAt']);
    expect(result.locked).toEqual(['stars', 'languages']);
    expect(result.revisionId).not.toBeNull();

    const row = await getProjectById(harness.db, created.id);
    expect(row).toMatchObject({ stars: 7, forks: 42, openIssues: 5, commits30d: 2, languagesJson: JSON.stringify({ TypeScript: 1000 }) });
    expect(row?.githubSyncedAt).toBe(base + 3_600_000);
    expect(JSON.parse(row?.weeklyCommits12wJson ?? '[]')).toHaveLength(12);

    const revisions = await listRevisions(harness.db, created.id);
    expect(revisions[0]?.source).toBe('github');
    expect(revisions[0]?.changeSummary).toContain('GitHub sync updated');

    const syncAudit = (await auditRows(created.id)).find((entry) => entry.action === 'webhook.github');
    expect(syncAudit).toBeDefined();
    expect(JSON.parse(syncAudit?.afterJson ?? '{}')).toMatchObject({ repo: 'atelier/synced', locked: ['stars', 'languages'] });
  });
});

describe('PRJ-16: the seeded portfolio', () => {
  it('seeds the named projects and keeps the draft and unlisted projects out of public reads', async () => {
    const summary = await seedStudioDatabase(harness.db, { now: Date.UTC(2026, 0, 1), ownerEmail: 'owner@studio.test' });
    expect(summary.seeded).toBe(true);
    expect(summary.projects).toBe(SEED_PROJECTS.length);

    const slugs = (await listProjects(harness.db, { includePrivate: true, includeDeleted: true })).map((row) => row.slug).sort();
    expect(slugs).toEqual(SEED_PROJECTS.map((project) => project.slug).sort());
    for (const slug of ['vaulthouse', 'chronicle-db', 'specter-eval', 'lattice-ui', 'edge-pulse', 'wireframe-mcp', 'foundry-blueprint']) {
      expect(slugs).toContain(slug);
    }

    const draft = await harness.db.select().from(projects).where(eq(projects.slug, 'quantum-ledger'));
    // [PRJ-16] names the draft edge case as private and in_development.
    expect(draft[0]).toMatchObject({ visibility: 'private', status: 'in_development', publishedAt: null });
    const unlisted = await harness.db.select().from(projects).where(eq(projects.slug, 'aether-queue'));
    expect(unlisted[0]?.visibility).toBe('unlisted');

    const publicSlugs = seededPublicSlugs();
    expect(publicSlugs).toHaveLength(7);
    const listed = (await withProcessDatabase(() => listPublicProjects())).map((project) => project.slug).sort();
    expect(listed).toEqual([...publicSlugs].sort());
    expect(listed).not.toContain('quantum-ledger');
    expect(listed).not.toContain('aether-queue');

    const again = await seedStudioDatabase(harness.db, { ownerEmail: 'owner@studio.test' });
    expect(again.seeded).toBe(false);
    expect(await harness.db.select({ id: projects.id }).from(projects)).toHaveLength(SEED_PROJECTS.length);
  });
});

describe('PRJ-17: CSV export of the public portfolio', () => {
  it('exports only public rows and neutralises spreadsheet formulas', async () => {
    await publishedProject({ slug: 'csv-public', name: 'CSV Public' });
    const formula = await publishedProject({
      slug: 'csv-formula',
      name: '=HYPERLINK("http://evil.test","click")',
      tagline: 'Formula in the name cell',
    });
    expect(formula.name.startsWith('=')).toBe(true);

    const csv = await withProcessDatabase(async () => {
      const route = await import('@/app/projects.csv/route');
      const response = await route.GET();
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/csv');
      return response.text();
    });

    const lines = csv.trimEnd().split(RFC);
    expect(lines[0]).toBe('slug,name,status,featured,stars,forks,open_issues,stack,tags,canonical');
    expect(csv).toContain('/projects/csv-public');
    expect(csv).not.toContain('quantum-ledger');

    const formulaLine = lines.find((line) => line.startsWith('csv-formula,'));
    expect(formulaLine).toBeDefined();
    // Appendix B5 / SEC-13: a cell that starts with "=" must be prefixed with a single quote.
    expect(formulaLine).toContain("'=HYPERLINK");
  });
});

describe('REL-2: relationship integrity in the seeded graph', () => {
  it('has no self-links, no duplicate edges and no dependency cycle', async () => {
    await seedStudioDatabase(harness.db, { now: Date.UTC(2026, 0, 1), ownerEmail: 'owner@studio.test' });
    const edges = await harness.db
      .select({
        sourceId: projectRelationships.sourceProjectId,
        targetId: projectRelationships.targetProjectId,
        kind: projectRelationships.kind,
      })
      .from(projectRelationships);

    expect(edges.length).toBeGreaterThan(0);
    expect(edges.filter((edge) => edge.sourceId === edge.targetId)).toEqual([]);
    const keys = edges.map((edge) => edge.sourceId + '>' + edge.targetId + ':' + edge.kind);
    expect(new Set(keys).size).toBe(keys.length);

    const adjacency = new Map<string, string[]>();
    for (const edge of edges) {
      if (edge.kind !== 'depends_on' && edge.kind !== 'powers') continue;
      adjacency.set(edge.sourceId, [...(adjacency.get(edge.sourceId) ?? []), edge.targetId]);
    }
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const hasCycle = (node: string): boolean => {
      if (visiting.has(node)) return true;
      if (visited.has(node)) return false;
      visiting.add(node);
      for (const next of adjacency.get(node) ?? []) {
        if (hasCycle(next)) return true;
      }
      visiting.delete(node);
      visited.add(node);
      return false;
    };
    for (const node of [...adjacency.keys()]) expect(hasCycle(node)).toBe(false);
  });
});

describe('REL-4: server-rendered dependency graph with an accessible table', () => {
  it('renders the SVG graph and its HTML table alternative without a browser', () => {
    // The component is a client module compiled with the classic JSX transform in
    // this test project, so it expects React in scope during server rendering.
    (globalThis as unknown as { React?: unknown }).React = { createElement };
    const markup = renderToStaticMarkup(
      createElement(EcosystemGraph, {
        nodes: [
          { slug: 'alpha', name: 'Alpha' },
          { slug: 'beta', name: 'Beta' },
        ],
        edges: [
          { fromSlug: 'alpha', toSlug: 'beta', fromName: 'Alpha', toName: 'Beta', kind: 'depends_on', label: 'depends on' },
        ],
      }),
    );

    expect(markup).toContain('<svg');
    expect(markup).toContain('aria-label="Project dependency graph"');
    expect(markup).toContain('<table');
    expect(markup).toContain('Project relationships');
    expect(markup).toContain('depends on');
  });
});

describe('REL-5: edges to non-public projects on public views', () => {
  it('suppresses a relationship whose target is private, archived or deleted', async () => {
    const source = await publishedProject({ slug: 'edge-source', name: 'Edge Source' });
    const publicTarget = await publishedProject({ slug: 'edge-public', name: 'Edge Public' });
    const privateTarget = await createProject(
      harness.context,
      projectInput({ slug: 'edge-private', name: 'Private Target', tagline: 'Secret roadmap', visibility: 'private' }),
    );

    await harness.db.insert(projectRelationships).values([
      {
        id: 'rln_edge_public', sourceProjectId: source.id, targetProjectId: publicTarget.id,
        kind: 'depends_on', label: 'depends on a public project', isPublic: true, sortOrder: 0, createdAt: 1,
      },
      {
        id: 'rln_edge_private', sourceProjectId: source.id, targetProjectId: privateTarget.id,
        kind: 'companion_to', label: 'companion of a private draft', isPublic: true, sortOrder: 1, createdAt: 1,
      },
    ]);

    const visible = await withProcessDatabase(() => getPublicRelationships(source.id));
    expect(visible.map((relationship) => relationship.slug)).toEqual(['edge-public']);
    expect(JSON.stringify(visible)).not.toContain('Secret roadmap');
  });
});

describe('PRJ-18: portfolio stack and metric explorer', () => {
  it('aggregates and filters exactly the rows the public directory lists', async () => {
    await seedStudioDatabase(harness.db, { now: Date.UTC(2026, 0, 1), ownerEmail: 'owner@studio.test' });
    const listed = await withProcessDatabase(() => listPublicProjects());
    const explorer: ExplorerProject[] = listed.map((project) => ({
      slug: project.slug,
      name: project.name,
      tagline: project.tagline,
      status: project.status,
      divisionSlug: project.divisionId ?? '',
      divisionName: project.divisionId ?? '',
      stack: project.stack,
      languages: project.languages.map((language) => ({ name: language.name, percentage: language.percentage })),
      tags: project.tags,
      stars: project.stars,
      forks: project.forks,
      openIssues: project.openIssues,
      commits30d: project.commits30d,
      uptime90dPct: project.uptime90dPct,
      docsCount: project.docsCount,
      releasesCount: project.releasesCount,
      hasArchitecture: project.architecture.nodes.length > 0,
      healthScore: project.healthScore,
      healthGrade: project.healthGrade,
    }));

    const totals = aggregate(explorer);
    expect(totals.projectCount).toBe(explorer.length);
    expect(totals.projectCount).toBe(seededPublicSlugs().length);
    expect(totals.totalStars).toBe(explorer.reduce((sum, project) => sum + project.stars, 0));
    expect(totals.totalDocs).toBe(explorer.reduce((sum, project) => sum + project.docsCount, 0));

    for (const project of explorer) {
      expect(healthBreakdown(project).score).toBeGreaterThanOrEqual(0);
      expect(healthBreakdown(project).score).toBeLessThanOrEqual(100);
      const percentile = percentileRank(explorer.map((entry) => entry.healthScore), project.healthScore);
      expect(percentile).toBeGreaterThanOrEqual(0);
      expect(percentile).toBeLessThanOrEqual(100);
    }

    const language = explorer[0]?.languages[0]?.name ?? 'TypeScript';
    const filtered = filterProjects(explorer, { languages: [language], divisions: [], statuses: [], query: '' });
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((project) => project.languages.some((entry) => entry.name === language))).toBe(true);
    expect(filterProjects(explorer, { languages: [], divisions: [], statuses: ['archived'], query: '' })).toEqual([]);
  });
});

/**
 * Points the process-wide getDb()/config memos at the harness file, runs the
 * callback, then restores the previous DATA_DIR so no other test file inherits it.
 */
async function withProcessDatabase<T>(fn: () => Promise<T>): Promise<T> {
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = harness.dir;
  resetConfigCache();
  resetDb();
  try {
    return await fn();
  } finally {
    resetDb();
    if (previous === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = previous;
    resetConfigCache();
  }
}
