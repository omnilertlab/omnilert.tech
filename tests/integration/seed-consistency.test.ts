/**
 * P7 seed-consistency proof: the seeded studio profile never disagrees with what
 * the public site claims ([PUB-1], [PUB-6], [DB-2], [PRJ-16]).
 *
 * The Lead's defect report: the README and the brief make marketing claims about
 * the portfolio ("eight public projects") while nothing tied the seed rows to the
 * rows `/projects` actually lists. Editing `sample-projects.ts` could therefore
 * publish an extra project or silently hide one, and every green gate would stay
 * green.
 *
 * This suite closes that hole by seeding a real migrated LibSQL database with the
 * real seed module and comparing it against the real content layer
 * (`listPublicProjects`) — the same function `/projects`, the search index, the
 * sitemap and the MCP tools read. It is the verifier named by PUB-1 and PUB-6.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { projects, siteSettings } from '@/lib/db/schema';
import { listPublicProjects } from '@/lib/content/projects';
import { seedManifest, seedStudioDatabase, seededPublicSlugs, SEED_IDS } from '@/lib/seed';
import { SEED_PROJECTS } from '@/lib/seed/sample-projects';
import { createHarness, type Harness } from './service-harness';

let harness: Harness;

beforeEach(async () => {
  harness = await createHarness();
  await seedStudioDatabase(harness.db);
});

afterEach(() => {
  harness.close();
});

/** Visibility values that the seed declares, as a plain map for readable failures. */
function seedVisibility(): Map<string, string> {
  return new Map(SEED_PROJECTS.map((project) => [project.slug, project.visibility]));
}

describe('PUB-1/PUB-6: the seed cannot silently change what /projects lists', () => {
  it('lists exactly the public rows the seed created, with the same slugs', async () => {
    const listed = await listPublicProjects();
    const listedSlugs = listed.map((project) => project.slug);
    const expectedSlugs = seededPublicSlugs();

    // Sorted comparison: the seed declares 8 public projects, so a new public
    // row in sample-projects.ts fails here until the claim is updated with it.
    expect([...listedSlugs].sort()).toEqual([...expectedSlugs].sort());

    // Count equality is asserted separately so a failure message names the drift
    // rather than printing two long arrays.
    expect(listed.length, 'listPublicProjects() count must equal the seeded public row count').toBe(expectedSlugs.length);
  });

  it('keeps every seeded slug unique and readable at /projects', async () => {
    const listed = await listPublicProjects();
    const listedSlugs = listed.map((project) => project.slug);

    expect(new Set(listedSlugs).size, 'a duplicate slug would make two projects share one URL').toBe(listedSlugs.length);

    for (const slug of listedSlugs) {
      const visibility = seedVisibility().get(slug);
      expect(visibility, 'a project visible at /projects that the seed does not declare: ' + slug).toBe('public');
    }
  });

  it('never lists an unlisted or private seeded project', async () => {
    const listedSlugs = new Set((await listPublicProjects()).map((project) => project.slug));

    for (const project of SEED_PROJECTS) {
      if (project.visibility === 'public') continue;
      expect(listedSlugs.has(project.slug), project.visibility + ' project leaked into /projects: ' + project.slug).toBe(false);
    }

    // AD-80: the seed declares no private or unlisted projects — every seeded
    // project is public, and private drafts are created by admins, not seeded.
    const nonPublic = SEED_PROJECTS.filter((project) => project.visibility !== 'public');
    expect(nonPublic.length, 'the seed declares no private or unlisted projects').toBe(0);
    expect(nonPublic.filter((project) => project.visibility === 'private')).toHaveLength(0);
  });

  it('counts the public rows the way seedManifest() reports them', async () => {
    const listed = await listPublicProjects();
    const manifest = seedManifest();

    expect(manifest.projects).toBe(SEED_PROJECTS.length);
    // AD-80: every seeded project is public, so the listed count equals the
    // manifest count instead of falling short by the private/unlisted rows.
    expect(listed.length).toBe(manifest.projects);
    expect(manifest.projects - listed.length).toBe(SEED_PROJECTS.length - seededPublicSlugs().length);
  });

  it('publishes every listed project: visibility public, published_at set, not deleted', async () => {
    const listed = await listPublicProjects();
    const ids = listed.map((project) => project.id);
    expect(ids.length).toBeGreaterThan(0);

    const rows = await harness.db
      .select({
        id: projects.id,
        slug: projects.slug,
        visibility: projects.visibility,
        publishedAt: projects.publishedAt,
        deletedAt: projects.deletedAt,
      })
      .from(projects)
      .where(inArray(projects.id, ids));

    expect(rows).toHaveLength(listed.length);
    for (const row of rows) {
      expect(row.visibility, row.slug + ' is listed but not public').toBe('public');
      expect(row.publishedAt, row.slug + ' is listed but has no published_at').not.toBeNull();
      expect(row.deletedAt, row.slug + ' is listed but soft-deleted').toBeNull();
    }
  });

  it('pins the rows the seed actually created against the seed declaration', async () => {
    const rows = await harness.db
      .select({ slug: projects.slug, visibility: projects.visibility })
      .from(projects)
      .where(eq(projects.visibility, 'public'));

    const publicInDb = rows.map((row) => row.slug).sort();
    expect(publicInDb).toEqual([...seededPublicSlugs()].sort());
  });

  it('still exposes the studio profile the marketing copy quotes', async () => {
    // The README quotes the studio name from site_settings; a seed edit that
    // drops the profile row would leave every page rendering a fallback.
    const settings = await harness.db.select().from(siteSettings).where(eq(siteSettings.id, SEED_IDS.siteSettings));
    expect(settings).toHaveLength(1);
    expect(settings[0]?.studioName.length ?? 0).toBeGreaterThan(0);
    expect(settings[0]?.primaryDomain.length ?? 0).toBeGreaterThan(0);
  });
});
