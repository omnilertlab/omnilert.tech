/**
 * Idempotent studio seed ([DB-2], [PRJ-16]).
 *
 * AD-80: `seedStudioDatabase()` writes the studio profile, six divisions and
 * eight public projects inside a single transaction. No docs, releases, roadmap
 * items or relationships are seeded — the demo content that used to fill those
 * tables was deleted with the demo projects, and real content is added only
 * when real content exists. It is safe to call repeatedly: existing rows are
 * detected by slug and left untouched, so a re-run never duplicates or
 * overwrites admin edits.
 */
import { eq } from 'drizzle-orm';
import type { DbClient } from '@/lib/db/index';
import {
  divisions,
  projectDocs,
  projectRelationships,
  projectReleases,
  projectRoadmapItems,
  projects,
  siteSettings,
  users,
} from '@/lib/db/schema';
import { SEED_EPOCH, stableId } from '@/lib/ids';
import { getConfig } from '@/lib/config';
import { assertDocsMatchProjects, buildDocRows, seededDocCount } from '@/lib/seed/docs';
import { SEED_GUIDES, buildGuideRows } from '@/lib/seed/guides';
import { buildRelationshipRows, SEED_RELATIONSHIPS } from '@/lib/seed/relationships';
import { buildReleaseRows, SEED_RELEASES } from '@/lib/seed/releases';
import { buildRoadmapRows, SEED_ROADMAP_ITEMS } from '@/lib/seed/roadmap';
import { buildProjectRow, SEED_PROJECTS } from '@/lib/seed/sample-projects';
import { buildDivisionRow, buildSiteSettingsRow, SEED_DIVISIONS, STUDIO_PROFILE } from '@/lib/seed/studio-profile';

export interface SeedSummary {
  readonly seeded: boolean;
  readonly siteSettings: number;
  readonly divisions: number;
  readonly projects: number;
  readonly docs: number;
  readonly releases: number;
  readonly roadmapItems: number;
  readonly relationships: number;
}

/** Stable ids keep seed rows addressable across re-runs and tests. */
export const SEED_IDS = {
  siteSettings: stableId('ss_', 'studio-profile'),
  owner: stableId('usr_', 'owner'),
  division: (slug: string) => stableId('div_', slug),
  project: (slug: string) => stableId('prj_', slug),
};

/**
 * Email of the seeded owner account ([SEC-2], [CFG-2]).
 *
 * The resolved `ADMIN_EMAIL` is the single source of truth: when the seed
 * composed its own address, a fresh database held an owner the dev quick-login
 * could never find and the first sign-in failed with "no owner account".
 */
export function seededOwnerEmail(config: { readonly raw: { readonly ADMIN_EMAIL: string } } = getConfig()): string {
  return config.raw.ADMIN_EMAIL.trim();
}


/** Counts the rows the seed would create (used by tests and /api/health). */
export function seedManifest(): SeedSummary {
  return {
    seeded: true,
    siteSettings: 1,
    divisions: SEED_DIVISIONS.length,
    projects: SEED_PROJECTS.length,
    docs: seededDocCount() + SEED_GUIDES.length,
    releases: SEED_RELEASES.length,
    roadmapItems: SEED_ROADMAP_ITEMS.length,
    relationships: SEED_RELATIONSHIPS.length,
  };
}

/**
 * Seeds the studio database. When `site_settings` and `projects` already hold
 * rows the call is a no-op that reports `seeded: false` (idempotency, [DB-2]).
 */
export async function seedStudioDatabase(
  db: DbClient,
  options: { now?: number; ownerEmail?: string } = {},
): Promise<SeedSummary> {
  const now = options.now ?? SEED_EPOCH;
  const ownerEmail = options.ownerEmail ?? seededOwnerEmail();
  assertDocsMatchProjects();
  return db.transaction(async (tx) => {
    const existingSettings = await tx.select({ id: siteSettings.id }).from(siteSettings).limit(1);
    const existingProjects = await tx.select({ id: projects.id }).from(projects).limit(1);
    if (existingSettings.length > 0 && existingProjects.length > 0) {
      return {
        seeded: false,
        siteSettings: 0,
        divisions: 0,
        projects: 0,
        docs: 0,
        releases: 0,
        roadmapItems: 0,
        relationships: 0,
      };
    }

    await tx.insert(siteSettings).values(buildSiteSettingsRow(SEED_IDS.siteSettings, now)).onConflictDoNothing();
    await tx
      .insert(users)
      .values({
        id: SEED_IDS.owner,
        email: ownerEmail,
        displayName: STUDIO_PROFILE.studioShortName + ' owner',
        role: 'owner',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();

    const divisionRows = SEED_DIVISIONS.map((division) => buildDivisionRow(SEED_IDS.division(division.slug), division, now));
    await tx.insert(divisions).values(divisionRows).onConflictDoNothing();

    const divisionIdBySlug = new Map<string, string>();
    for (const division of SEED_DIVISIONS) divisionIdBySlug.set(division.slug, SEED_IDS.division(division.slug));
    const projectRows = SEED_PROJECTS.map((project) =>
      buildProjectRow(SEED_IDS.project(project.slug), project, divisionIdBySlug.get(project.divisionSlug) ?? null, now),
    );
    await tx.insert(projects).values(projectRows).onConflictDoNothing();

    const projectIdBySlug = new Map<string, string>();
    for (const project of SEED_PROJECTS) projectIdBySlug.set(project.slug, SEED_IDS.project(project.slug));

    const docRows = buildDocRows(projectIdBySlug, now);
    if (docRows.length > 0) await tx.insert(projectDocs).values(docRows).onConflictDoNothing();
    // Studio-wide guides are documentation rows with no project ([PUB-11]). They used
    // to be seeded only in the per-project reset path, so a fresh database had none
    // and /docs listed a single page against twelve seeded guides.
    const guideRows = buildGuideRows(now);
    if (guideRows.length > 0) await tx.insert(projectDocs).values(guideRows).onConflictDoNothing();
    const releaseRows = buildReleaseRows(projectIdBySlug, now);
    if (releaseRows.length > 0) await tx.insert(projectReleases).values(releaseRows).onConflictDoNothing();
    const roadmapRows = buildRoadmapRows(projectIdBySlug, now);
    if (roadmapRows.length > 0) await tx.insert(projectRoadmapItems).values(roadmapRows).onConflictDoNothing();
    const relationshipRows = buildRelationshipRows(projectIdBySlug, now);
    if (relationshipRows.length > 0) await tx.insert(projectRelationships).values(relationshipRows).onConflictDoNothing();

    return {
      seeded: true,
      siteSettings: 1,
      divisions: divisionRows.length,
      projects: projectRows.length,
      docs: docRows.length + guideRows.length,
      releases: releaseRows.length,
      roadmapItems: roadmapRows.length,
      relationships: relationshipRows.length,
    };
  });
}

/** Returns the seeded project id for a slug, or null when it was never seeded. */
/** Adds the verified flagship to databases populated before migration 0006. */
export async function repairFounderProductionContent(
  db: DbClient,
  options: { now?: number } = {},
): Promise<boolean> {
  const flagship = SEED_PROJECTS.find((project) => project.slug === 'omnilert-lab');
  if (!flagship) throw new Error('Founder flagship seed is missing');
  const existing = await db.select({ id: projects.id }).from(projects).where(eq(projects.slug, flagship.slug)).limit(1);
  if (existing.length > 0) return false;
  const now = options.now ?? Date.now();
  const division = SEED_DIVISIONS.find((entry) => entry.slug === flagship.divisionSlug);
  const divisionId = division ? SEED_IDS.division(division.slug) : null;
  await db.transaction(async (tx) => {
    if (division && divisionId) {
      await tx.insert(divisions).values(buildDivisionRow(divisionId, division, now)).onConflictDoNothing();
    }
    await tx.insert(projects).values(buildProjectRow(SEED_IDS.project(flagship.slug), flagship, divisionId, now)).onConflictDoNothing();
  });
  return true;
}

export async function findSeededProjectId(db: DbClient, slug: string): Promise<string | null> {
  const rows = await db.select({ id: projects.id }).from(projects).where(eq(projects.slug, slug)).limit(1);
  return rows[0]?.id ?? null;
}

/** Public slugs seeded by this module (private drafts excluded). */
export function seededPublicSlugs(): string[] {
  return SEED_PROJECTS.filter((project) => project.visibility === 'public').map((project) => project.slug);
}

/** Re-seeds a single project subtree; used by `pnpm db:seed --force`. */
export async function resetSeededProjectSubtree(db: DbClient, slug: string): Promise<number> {
  const projectId = await findSeededProjectId(db, slug);
  if (!projectId) return 0;
  const now = SEED_EPOCH;
  return db.transaction(async (tx) => {
    await tx.delete(projectDocs).where(eq(projectDocs.projectId, projectId));
    await tx.delete(projectReleases).where(eq(projectReleases.projectId, projectId));
    await tx.delete(projectRoadmapItems).where(eq(projectRoadmapItems.projectId, projectId));
    const projectRow = SEED_PROJECTS.find((project) => project.slug === slug);
    if (!projectRow) return 0;
    const single = new Map<string, string>([[slug, projectId]]);
    const docs = buildDocRows(single, now);
    if (docs.length > 0) await tx.insert(projectDocs).values(docs).onConflictDoNothing();
    return docs.length;
  });
}

/** Export surface: guides + counts are reused by data layers and admin dashboards. */
export const SEED_COUNTS = {
  divisions: SEED_DIVISIONS.length,
  projects: SEED_PROJECTS.length,
  guides: SEED_GUIDES.length,
  releases: SEED_RELEASES.length,
  roadmapItems: SEED_ROADMAP_ITEMS.length,
  relationships: SEED_RELATIONSHIPS.length,
} as const;

export { SEED_GUIDES } from '@/lib/seed/guides';
export { SEED_PROJECTS, PRIVATE_SEED_SLUGS, UNLISTED_SEED_SLUGS } from '@/lib/seed/sample-projects';
export { SEED_DIVISIONS, STUDIO_PROFILE } from '@/lib/seed/studio-profile';
export { SEED_DOCS, seededDocCount } from '@/lib/seed/docs';
export { SEED_RELEASES } from '@/lib/seed/releases';
export { SEED_ROADMAP_ITEMS } from '@/lib/seed/roadmap';
export { SEED_RELATIONSHIPS, resolveBidirectionalEdges } from '@/lib/seed/relationships';