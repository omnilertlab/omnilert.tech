/**
 * P3 service proof [PRJ-8]/[PRJ-9]: release CRUD with semver validation and the
 * five bullet categories, roadmap milestones, the roadmap -> release conversion
 * and the settings/feature-flag tier rules ([PRJ-15]).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { auditLogs, projectRoadmapItems, projectReleases } from '@/lib/db/schema';
import { createProject } from '@/lib/services/projects';
import {
  compareSemver,
  createRelease,
  deleteRelease,
  getRelease,
  listReleases,
  parseSemver,
  publishRelease,
  releaseFromRoadmapItem,
  renderReleaseBody,
  updateRelease,
} from '@/lib/services/releases';
import {
  createRoadmapItem,
  deleteRoadmapItem,
  getRoadmapItem,
  listRoadmapItems,
  roadmapByQuarter,
  setRoadmapItemVisibility,
  updateRoadmapItem,
} from '@/lib/services/roadmap';
import { getFeatureFlags, getSiteSettings, requireSiteSettings, setFeatureFlag, updateSiteSettings } from '@/lib/services/settings';
import { isServiceError } from '@/lib/services/errors';
import { seedStudioDatabase } from '@/lib/seed/index';
import { createHarness, projectInput, type Harness } from './service-harness';

let harness: Harness;
let projectId: string;

beforeEach(async () => {
  harness = await createHarness();
  await seedStudioDatabase(harness.db);
  const project = await createProject(harness.context, projectInput({ slug: 'release-project' }));
  projectId = project.id;
});

afterEach(() => {
  harness.close();
});

describe('PRJ-8: release CRUD', () => {
  it('creates a release with categorised bullets and derives the body', async () => {
    const release = await createRelease(harness.context, projectId, {
      version: '1.2.0',
      title: 'Categorised',
      added: ['new thing'],
      fixed: ['old bug'],
      security: ['patched CVE'],
      breaking: ['shapes changed'],
    });
    expect(release.version).toBe('1.2.0');
    expect(JSON.parse(release.addedJson)).toEqual(['new thing']);
    expect(JSON.parse(release.securityJson)).toEqual(['patched CVE']);
    expect(release.bodyMarkdown).toContain('### Added');
    expect(release.bodyMarkdown).toContain('### Security');
    expect(release.isPublished).toBe(false);
  });

  it('rejects an invalid semantic version', async () => {
    await expect(createRelease(harness.context, projectId, { version: '1.2', title: 'Bad' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
    await expect(createRelease(harness.context, projectId, { version: 'v1.2.0', title: 'Bad' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
  });

  it('rejects a duplicate version in the same project', async () => {
    await createRelease(harness.context, projectId, { version: '2.0.0', title: 'First' });
    await expect(createRelease(harness.context, projectId, { version: '2.0.0', title: 'Second' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
  });

  it('updates categories without dropping untouched ones', async () => {
    const release = await createRelease(harness.context, projectId, {
      version: '1.0.1',
      title: 'Patch',
      added: ['a'],
      fixed: ['b'],
    });
    const updated = await updateRelease(harness.context, release.id, { fixed: ['b', 'c'] });
    expect(JSON.parse(updated.addedJson)).toEqual(['a']);
    expect(JSON.parse(updated.fixedJson)).toEqual(['b', 'c']);
  });

  it('publishes and lists releases newest first', async () => {
    const older = await createRelease(harness.context, projectId, { version: '0.9.0', title: 'Older', releasedAt: 1_000 });
    const newer = await createRelease(harness.context, projectId, { version: '1.0.0', title: 'Newer', releasedAt: 2_000 });
    await publishRelease(harness.context, older.id);
    await publishRelease(harness.context, newer.id);
    const published = await listReleases(harness.db, projectId, { publishedOnly: true });
    expect(published.map((row) => row.version)).toEqual(['1.0.0', '0.9.0']);
  });

  it('refuses to delete a published release', async () => {
    const release = await createRelease(harness.context, projectId, { version: '3.0.0', title: 'Live', isPublished: true });
    await expect(deleteRelease(harness.context, release.id)).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
    const draft = await createRelease(harness.context, projectId, { version: '3.0.1', title: 'Draft' });
    await deleteRelease(harness.context, draft.id);
    expect(await getRelease(harness.db, projectId, '3.0.1')).toBeNull();
  });

  it('keeps the stored release date when an update omits it', async () => {
    const release = await createRelease(harness.context, projectId, { version: '4.0.0', title: 'Dated', releasedAt: 1_700_000_000_000 });
    const updated = await updateRelease(harness.context, release.id, { title: 'Dated 2' });
    expect(updated.releasedAt).toBe(1_700_000_000_000);
  });

  it('compares and parses semantic versions', () => {
    expect(compareSemver('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemver('2.0.0', '2.0.0')).toBe(0);
    expect(parseSemver('1.0.0-beta.2')).toMatchObject({ major: 1, minor: 0, patch: 0, prerelease: 'beta.2' });
    expect(parseSemver('nope')).toBeNull();
    expect(renderReleaseBody({ added: [], changed: [], fixed: [], security: [], breaking: [] })).toBe('');
  });
});

describe('PRJ-9: roadmap milestones', () => {
  it('creates a milestone with a quarter label and priority', async () => {
    const item = await createRoadmapItem(harness.context, projectId, {
      title: 'Sharded log',
      quarterLabel: '2026-Q2',
      priority: 1,
      status: 'planned',
    });
    expect(item.quarterLabel).toBe('2026-Q2');
    expect(item.priority).toBe(1);
    expect(item.shippedAt).toBeNull();
  });

  it('stamps shippedAt exactly once when a milestone ships', async () => {
    const item = await createRoadmapItem(harness.context, projectId, { title: 'Ship me', status: 'planned' });
    const shipped = await updateRoadmapItem(harness.context, item.id, { status: 'shipped' });
    expect(shipped.shippedAt).toBe(harness.context.clock().getTime());
    harness.setNow(harness.context.clock().getTime() + 86_400_000);
    const again = await updateRoadmapItem(harness.context, item.id, { status: 'shipped', title: 'Ship me 2' });
    expect(again.shippedAt).toBe(shipped.shippedAt);
    const unshipped = await updateRoadmapItem(harness.context, item.id, { status: 'in_progress' });
    expect(unshipped.shippedAt).toBeNull();
  });

  it('rejects a malformed quarter label', async () => {
    await expect(
      createRoadmapItem(harness.context, projectId, { title: 'Bad quarter', quarterLabel: 'Q2 2026' }),
    ).rejects.toSatisfy((error: unknown) => isServiceError(error) && error.code === 'validation');
  });

  it('toggles the public flag and filters the public timeline', async () => {
    const internal = await createRoadmapItem(harness.context, projectId, { title: 'Internal', isPublic: false });
    await createRoadmapItem(harness.context, projectId, { title: 'Public', isPublic: true });
    expect((await listRoadmapItems(harness.db, projectId, { publicOnly: true })).map((row) => row.title)).toEqual(['Public']);
    await setRoadmapItemVisibility(harness.context, internal.id, true);
    expect(await listRoadmapItems(harness.db, projectId, { publicOnly: true })).toHaveLength(2);
  });

  it('groups milestones by quarter', async () => {
    await createRoadmapItem(harness.context, projectId, { title: 'One', quarterLabel: '2026-Q1' });
    await createRoadmapItem(harness.context, projectId, { title: 'Two', quarterLabel: '2026-Q3' });
    const grouped = await roadmapByQuarter(harness.db, projectId, { publicOnly: true });
    expect(Object.keys(grouped)).toEqual(['2026-Q1', '2026-Q3']);
  });

  it('deletes a milestone and audits it', async () => {
    const item = await createRoadmapItem(harness.context, projectId, { title: 'Doomed' });
    await deleteRoadmapItem(harness.context, item.id);
    expect(await getRoadmapItem(harness.db, item.id)).toBeNull();
    const rows = await harness.db.select().from(auditLogs).where(and(eq(auditLogs.action, 'roadmap.delete'), eq(auditLogs.entityId, item.id)));
    expect(rows).toHaveLength(1);
  });

  it('converts a roadmap item into a release draft in one transaction', async () => {
    const item = await createRoadmapItem(harness.context, projectId, { title: 'Shipped feature', status: 'shipped' });
    const { release, roadmapItemId } = await releaseFromRoadmapItem(harness.context, item.id, {
      version: '5.0.0',
      title: 'Shipped feature release',
    });
    expect(release.version).toBe('5.0.0');
    expect(release.isPublished).toBe(false);
    expect(JSON.parse(release.addedJson)).toEqual(['Shipped feature']);
    const linked = await getRoadmapItem(harness.db, roadmapItemId);
    expect(linked?.releaseId).toBe(release.id);
    expect(linked?.status).toBe('shipped');
  });

  it('rejects a conversion that would duplicate a version', async () => {
    const item = await createRoadmapItem(harness.context, projectId, { title: 'Twice' });
    await createRelease(harness.context, projectId, { version: '6.0.0', title: 'Existing' });
    await expect(
      releaseFromRoadmapItem(harness.context, item.id, { version: '6.0.0', title: 'Clash' }),
    ).rejects.toSatisfy((error: unknown) => isServiceError(error) && error.code === 'conflict');
    const still = await getRoadmapItem(harness.db, item.id);
    expect(still?.releaseId).toBeNull();
  });

  it('rolls the conversion back completely when it fails', async () => {
    const item = await createRoadmapItem(harness.context, projectId, { title: 'Rejected' });
    await expect(releaseFromRoadmapItem(harness.context, item.id, { version: 'not-semver', title: 'Nope' })).rejects.toThrow();
    const rows = await harness.db.select().from(projectReleases).where(eq(projectReleases.projectId, projectId));
    expect(rows).toHaveLength(0);
  });
});

describe('PRJ-15: site settings and feature-flag tiers', () => {
  it('reads the seeded settings row', async () => {
    const settings = await requireSiteSettings(harness.db);
    expect(settings.id).toBeTypeOf('string');
    expect((await getSiteSettings(harness.db))?.id).toBe(settings.id);
  });

  it('updates settings with validation and audits the change', async () => {
    const updated = await updateSiteSettings(harness.context, { tagline: 'A sharper tagline' });
    expect(updated.tagline).toBe('A sharper tagline');
    const rows = await harness.db.select().from(auditLogs).where(eq(auditLogs.action, 'settings.update'));
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });

  it('rejects an invalid accent colour and an invalid domain', async () => {
    await expect(updateSiteSettings(harness.context, { accentHex: 'blue' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
    await expect(updateSiteSettings(harness.context, { primaryDomain: 'https://example.com' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
    await expect(updateSiteSettings(harness.context, {})).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
  });

  it('defaults Tier B flags off and Tier A flags on', async () => {
    const flags = await getFeatureFlags(harness.db);
    expect(flags.publicSiteEnabled).toBe(true);
    expect(flags.analyticsEnabled).toBe(false);
    expect(flags.agentsEnabled).toBe(false);
    expect(flags.webhooksEnabled).toBe(false);
  });

  it('persists an explicit flag change', async () => {
    const next = await setFeatureFlag(harness.context, 'analyticsEnabled', true);
    expect(next.analyticsEnabled).toBe(true);
    const reread = await getFeatureFlags(harness.db);
    expect(reread.analyticsEnabled).toBe(true);
    expect(reread.publicSiteEnabled).toBe(true);
  });

  it('survives corrupt feature-flag JSON by falling back to tier defaults', async () => {
    const settings = await requireSiteSettings(harness.db);
    const { siteSettings } = await import('@/lib/db/schema');
    await harness.db.update(siteSettings).set({ featureFlagsJson: '{broken' }).where(eq(siteSettings.id, settings.id));
    const flags = await getFeatureFlags(harness.db);
    expect(flags.analyticsEnabled).toBe(false);
    const repaired = await setFeatureFlag(harness.context, 'waitlistEnabled', true);
    expect(repaired.waitlistEnabled).toBe(true);
  });

  it('leaves unrelated milestone rows untouched when one is updated', async () => {
    const one = await createRoadmapItem(harness.context, projectId, { title: 'One' });
    const two = await createRoadmapItem(harness.context, projectId, { title: 'Two' });
    await updateRoadmapItem(harness.context, one.id, { priority: 5 });
    const rows = await harness.db.select().from(projectRoadmapItems).where(eq(projectRoadmapItems.id, two.id));
    expect(rows[0]?.priority).toBe(3);
  });
});
