import "server-only";

import { cache } from "react";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, type SQL } from "drizzle-orm";
import { getConfig } from "@/lib/config";
import { getDb, schema } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { assertSafeBlobKey } from "@/lib/blob";
import { computeHealthGrade, computeProjectHealthScore, computeVelocityDeltaPct, type ProjectHealthInput } from "@/lib/math";
import { parseJsonColumn, toDate } from "./json";
import {
  architectureSchema,
  customMetricsSchema,
  demoSpecSchema,
  languagesSchema,
  linksSchema,
  pricingTiersSchema,
  stringArraySchema,
  stackSchema,
  weeklyCommitsSchema,
  type Architecture,
  type CustomMetrics,
  type DemoSpec,
  type LanguageStat,
  type LinkItem,
  type PricingTier,
} from "./schemas";

type ProjectRow = typeof schema.projects.$inferSelect;

export interface ProjectRelease {
  id: string;
  version: string;
  title: string;
  bodyMarkdown: string;
  added: string[];
  changed: string[];
  fixed: string[];
  security: string[];
  breaking: string[];
  isPrerelease: boolean;
  releasedAt: Date;
}

export interface ProjectDoc {
  id: string;
  slug: string;
  title: string;
  summary: string;
  bodyMarkdown: string;
  section: string;
  tokenEstimate: number;
  sortOrder: number;
  updatedAt: Date;
}

export interface ProjectRoadmapItem {
  id: string;
  title: string;
  description: string;
  status: string;
  quarterLabel: string | null;
  priority: number;
  targetDate: Date | null;
  shippedAt: Date | null;
}

export interface ProjectRelationship {
  kind: string;
  label: string | null;
  slug: string;
  name: string;
  tagline: string;
}

export interface PublicProjectLogo {
  src: string;
  alt: string;
}

export interface PublicProject {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  descriptionMarkdown: string;
  status: string;
  visibility: string;
  contentOrigin: "manual" | "github" | "demo";
  githubSyncedAt: Date | null;
  repository: string | null;
  featured: boolean;
  divisionId: string | null;
  brandColorHex: string;
  logo: PublicProjectLogo | null;
  stack: string[];
  tags: string[];
  links: LinkItem[];
  languages: LanguageStat[];
  weeklyCommits: number[];
  velocityDeltaPct: number;
  stars: number;
  forks: number;
  openIssues: number;
  commits30d: number;
  uptime90dPct: number;
  pricingModel: string;
  pricingTiers: PricingTier[];
  features: string[];
  architecture: Architecture;
  customMetrics: CustomMetrics;
  demoSpec: DemoSpec;
  publishedAt: Date | null;
  updatedAt: Date;
  healthScore: number;
  healthGrade: "A" | "B" | "C" | "D" | "F";
  docsCount: number;
  releasesCount: number;
  latestRelease: ProjectRelease | null;
}

export interface ProjectFilters {
  division?: string | undefined;
  tag?: string | undefined;
  status?: string | undefined;
  query?: string | undefined;
  /** Machine-readable records never advertise demo fixtures, even in demo mode. */
  excludeDemo?: boolean | undefined;
  docsEnabled?: boolean | undefined;
  releasesEnabled?: boolean | undefined;
}

export interface PublicProjectQueryOptions {
  docsEnabled?: boolean | undefined;
  releasesEnabled?: boolean | undefined;
}

function healthStatusFor(status: string): ProjectHealthInput["healthStatus"] {
  if (status === "maintenance") return "maintenance";
  if (status === "live") return "operational";
  if (status === "beta" || status === "alpha") return "degraded";
  return "down";
}

interface PublicProjectExtras {
  docsCount: number;
  releasesCount: number;
  latestRelease: ProjectRelease | null;
  logo: PublicProjectLogo | null;
}

const LOGO_CONTENT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/svg+xml']);

function isSafeLogoAsset(asset: { key: string; contentType: string }): boolean {
  const mimeType = asset.contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!LOGO_CONTENT_TYPES.has(mimeType)) return false;
  try {
    assertSafeBlobKey(asset.key);
    // Encoding also rejects malformed Unicode before a key reaches a blob driver.
    encodeURIComponent(asset.key);
    return true;
  } catch {
    return false;
  }
}

/** Resolve logos in one query after the caller has selected only public rows. */
async function logosFor(rows: ProjectRow[]): Promise<Map<string, PublicProjectLogo>> {
  const logos = new Map<string, PublicProjectLogo>();
  const assetIds = [...new Set(rows.flatMap((row) => row.logoAssetId === null ? [] : [row.logoAssetId]))];
  if (assetIds.length === 0) return logos;
  const { db } = getDb();
  const assets = await db
    .select({ id: schema.mediaAssets.id, key: schema.mediaAssets.key, altText: schema.mediaAssets.altText, contentType: schema.mediaAssets.contentType })
    .from(schema.mediaAssets)
    .where(inArray(schema.mediaAssets.id, assetIds));
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  for (const row of rows) {
    if (row.logoAssetId === null) continue;
    const asset = assetsById.get(row.logoAssetId);
    if (!asset) continue;
    if (!isSafeLogoAsset(asset)) continue;
    logos.set(row.id, {
      src: '/api/projects/' + encodeURIComponent(row.slug) + '/logo',
      alt: asset.altText.trim() || row.name + ' logo',
    });
  }
  return logos;
}

export async function getPublicProjectLogoAsset(slug: string): Promise<{ key: string } | null> {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select({ key: schema.mediaAssets.key, contentType: schema.mediaAssets.contentType })
    .from(schema.projects)
    .innerJoin(schema.mediaAssets, eq(schema.projects.logoAssetId, schema.mediaAssets.id))
    .where(and(eq(schema.projects.slug, slug), ...publicConditions()))
    .limit(1);
  const asset = rows[0];
  if (!asset || !isSafeLogoAsset(asset)) return null;
  return { key: asset.key };
}

export function toPublicProject(row: ProjectRow, extras: PublicProjectExtras): PublicProject {
  const weeklyCommits = parseJsonColumn(weeklyCommitsSchema, row.weeklyCommits12wJson, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as number[]);
  const architecture = parseJsonColumn(architectureSchema, row.architectureJson, { nodes: [], edges: [], summary: "" });
  const links = parseJsonColumn(linksSchema, row.linksJson, []);
  const repository = links.find((link) => link.kind === "repo" || link.kind === "repository")?.href ?? null;
  const healthInput: ProjectHealthInput = {
    healthStatus: healthStatusFor(row.status),
    uptime90dPct: row.uptime90dPct,
    commits30d: row.commits30d,
    publishedDocsCount: extras.docsCount,
    hasArchitectureDiagram: architecture.nodes.length > 0,
    publishedReleasesCount: extras.releasesCount,
  };
  const healthScore = computeProjectHealthScore(healthInput);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    summary: row.summary,
    descriptionMarkdown: row.descriptionMarkdown,
    status: row.status,
    visibility: row.visibility,
    contentOrigin: row.contentOrigin,
    githubSyncedAt: row.githubSyncedAt === null ? null : toDate(row.githubSyncedAt),
    repository,
    featured: row.featured,
    divisionId: row.divisionId,
    brandColorHex: row.brandColorHex,
    logo: extras.logo,
    stack: parseJsonColumn(stackSchema, row.stackJson, []).map((entry) => entry.name),
    tags: parseJsonColumn(stringArraySchema, row.tagsJson, []),
    links,
    languages: parseJsonColumn(languagesSchema, row.languagesJson, []),
    weeklyCommits,
    velocityDeltaPct: computeVelocityDeltaPct(weeklyCommits),
    stars: row.stars,
    forks: row.forks,
    openIssues: row.openIssues,
    commits30d: row.commits30d,
    uptime90dPct: row.uptime90dPct,
    pricingModel: row.pricingModel,
    pricingTiers: parseJsonColumn(pricingTiersSchema, row.pricingTiersJson, []),
    features: parseJsonColumn(stringArraySchema, row.featureFlagsJson, []),
    architecture,
    customMetrics: parseJsonColumn(customMetricsSchema, row.customMetricsJson, []),
    demoSpec: parseJsonColumn(demoSpecSchema, row.demoSpecJson, { kind: 'none' as const }),
    publishedAt: row.publishedAt === null ? null : toDate(row.publishedAt),
    updatedAt: toDate(row.updatedAt),
    healthScore,
    healthGrade: computeHealthGrade(healthScore),
    docsCount: extras.docsCount,
    releasesCount: extras.releasesCount,
    latestRelease: extras.latestRelease,
  };
}

function publicConditions(): SQL[] {
  return [
    eq(schema.projects.visibility, "public"),
    isNotNull(schema.projects.publishedAt),
    isNull(schema.projects.deletedAt),
    ...demoConditions(),
  ];
}

function demoConditions(): SQL[] {
  return getConfig().raw.SHOW_DEMO_CONTENT === "true" ? [] : [ne(schema.projects.contentOrigin, "demo")];
}

async function countsFor(
  projectIds: string[],
  options: { docsEnabled: boolean; releasesEnabled: boolean },
): Promise<Map<string, { docs: number; releases: number }>> {
  const map = new Map<string, { docs: number; releases: number }>();
  if (projectIds.length === 0) return map;
  const { db } = getDb();
  const docs = options.docsEnabled
    ? await db
        .select({ projectId: schema.projectDocs.projectId })
        .from(schema.projectDocs)
        .where(and(inArray(schema.projectDocs.projectId, projectIds), eq(schema.projectDocs.isPublished, true)))
    : [];
  const releases = options.releasesEnabled
    ? await db
        .select({ projectId: schema.projectReleases.projectId })
        .from(schema.projectReleases)
        .where(and(inArray(schema.projectReleases.projectId, projectIds), eq(schema.projectReleases.isPublished, true)))
    : [];
  for (const id of projectIds) map.set(id, { docs: 0, releases: 0 });
  for (const row of docs) { const entry = row.projectId === null ? undefined : map.get(row.projectId); if (entry) entry.docs += 1; }
  for (const row of releases) { const entry = map.get(row.projectId); if (entry) entry.releases += 1; }
  return map;
}

export const listPublicProjects = cache(async (filters: ProjectFilters = {}): Promise<PublicProject[]> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const conditions = publicConditions();
  if (filters.excludeDemo) conditions.push(ne(schema.projects.contentOrigin, "demo"));
  if (filters.status) conditions.push(eq(schema.projects.status, filters.status as (typeof schema.PROJECT_STATUSES)[number]));
  if (filters.division) {
    const divisionRows = await db
      .select({ id: schema.divisions.id })
      .from(schema.divisions)
      .where(eq(schema.divisions.slug, filters.division))
      .limit(1);
    const division = divisionRows[0];
    if (!division) return [];
    conditions.push(eq(schema.projects.divisionId, division.id));
  }
  const rows = await db
    .select()
    .from(schema.projects)
    .where(and(...conditions))
    .orderBy(desc(schema.projects.featured), asc(schema.projects.sortOrder), asc(schema.projects.name));
  const docsFiltered = filters.tag || filters.query
    ? rows.filter((row) => {
        if (filters.tag && !parseJsonColumn(stringArraySchema, row.tagsJson, []).includes(filters.tag)) return false;
        if (filters.query) {
          const haystack = (row.name + " " + row.tagline + " " + row.summary).toLowerCase();
          if (!haystack.includes(filters.query.toLowerCase())) return false;
        }
        return true;
      })
    : rows;
  const projectIds = docsFiltered.map((row) => row.id);
  const docsEnabled = filters.docsEnabled !== false;
  const releasesEnabled = filters.releasesEnabled !== false;
  const [counts, latest, logos] = await Promise.all([
    countsFor(projectIds, { docsEnabled, releasesEnabled }),
    releasesEnabled ? latestReleases(projectIds) : Promise.resolve(new Map<string, ProjectRelease>()),
    logosFor(docsFiltered),
  ]);
  return docsFiltered.map((row) => {
    const entry = counts.get(row.id) ?? { docs: 0, releases: 0 };
    return toPublicProject(row, {
      docsCount: entry.docs,
      releasesCount: entry.releases,
      latestRelease: latest.get(row.id) ?? null,
      logo: logos.get(row.id) ?? null,
    });
  });
});

export const getPublicProject = cache(async (
  slug: string,
  options: PublicProjectQueryOptions = {},
): Promise<PublicProject | null> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.slug, slug), ...publicConditions()))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const docsEnabled = options.docsEnabled !== false;
  const releasesEnabled = options.releasesEnabled !== false;
  const [counts, latest, logos] = await Promise.all([
    countsFor([row.id], { docsEnabled, releasesEnabled }),
    releasesEnabled ? latestReleases([row.id]) : Promise.resolve(new Map<string, ProjectRelease>()),
    logosFor([row]),
  ]);
  const entry = counts.get(row.id) ?? { docs: 0, releases: 0 };
  return toPublicProject(row, {
    docsCount: entry.docs,
    releasesCount: entry.releases,
    latestRelease: latest.get(row.id) ?? null,
    logo: logos.get(row.id) ?? null,
  });
});

async function latestReleases(projectIds: string[]): Promise<Map<string, ProjectRelease>> {
  const map = new Map<string, ProjectRelease>();
  if (projectIds.length === 0) return map;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(schema.projectReleases)
    .where(and(inArray(schema.projectReleases.projectId, projectIds), eq(schema.projectReleases.isPublished, true)))
    .orderBy(desc(schema.projectReleases.releasedAt));
  for (const row of rows) {
    if (map.has(row.projectId)) continue;
    map.set(row.projectId, {
      id: row.id,
      version: row.version,
      title: row.title,
      bodyMarkdown: row.bodyMarkdown,
      added: parseJsonColumn(stringArraySchema, row.addedJson, []),
      changed: parseJsonColumn(stringArraySchema, row.changedJson, []),
      fixed: parseJsonColumn(stringArraySchema, row.fixedJson, []),
      security: parseJsonColumn(stringArraySchema, row.securityJson, []),
      breaking: parseJsonColumn(stringArraySchema, row.breakingJson, []),
      isPrerelease: row.isPrerelease,
      releasedAt: toDate(row.releasedAt),
    });
  }
  return map;
}

export const getPublicDocs = cache(async (projectId: string): Promise<ProjectDoc[]> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select()
    .from(schema.projectDocs)
    .where(and(eq(schema.projectDocs.projectId, projectId), eq(schema.projectDocs.isPublished, true)))
    .orderBy(asc(schema.projectDocs.sortOrder), asc(schema.projectDocs.title));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    bodyMarkdown: row.bodyMarkdown,
    section: row.section,
    tokenEstimate: row.tokenEstimate,
    sortOrder: row.sortOrder,
    updatedAt: toDate(row.updatedAt),
  }));
});

export const getPublicDoc = cache(async (projectId: string, slug: string): Promise<ProjectDoc | null> => {
  const docs = await getPublicDocs(projectId);
  return docs.find((doc) => doc.slug === slug) ?? null;
});

export const getPublicReleases = cache(async (projectId: string): Promise<ProjectRelease[]> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select()
    .from(schema.projectReleases)
    .where(and(eq(schema.projectReleases.projectId, projectId), eq(schema.projectReleases.isPublished, true)))
    .orderBy(desc(schema.projectReleases.releasedAt));
  return rows.map((row) => ({
    id: row.id,
    version: row.version,
    title: row.title,
    bodyMarkdown: row.bodyMarkdown,
    added: parseJsonColumn(stringArraySchema, row.addedJson, []),
    changed: parseJsonColumn(stringArraySchema, row.changedJson, []),
    fixed: parseJsonColumn(stringArraySchema, row.fixedJson, []),
    security: parseJsonColumn(stringArraySchema, row.securityJson, []),
    breaking: parseJsonColumn(stringArraySchema, row.breakingJson, []),
    isPrerelease: row.isPrerelease,
    releasedAt: toDate(row.releasedAt),
  }));
});

export async function getPublicRoadmapForProjects(projectIds: readonly string[]): Promise<Map<string, ProjectRoadmapItem[]>> {
  const roadmap = new Map(projectIds.map((id) => [id, [] as ProjectRoadmapItem[]]));
  if (projectIds.length === 0) return roadmap;
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select()
    .from(schema.projectRoadmapItems)
    .where(and(inArray(schema.projectRoadmapItems.projectId, [...projectIds]), eq(schema.projectRoadmapItems.isPublic, true)))
    .orderBy(asc(schema.projectRoadmapItems.projectId), asc(schema.projectRoadmapItems.sortOrder), desc(schema.projectRoadmapItems.priority));
  for (const row of rows) {
    roadmap.get(row.projectId)?.push({
      id: row.id,
      title: row.title,
      description: row.description,
      status: row.status,
      quarterLabel: row.quarterLabel,
      priority: row.priority,
      targetDate: row.targetDate === null ? null : toDate(row.targetDate),
      shippedAt: row.shippedAt === null ? null : toDate(row.shippedAt),
    });
  }
  return roadmap;
}

export const getPublicRoadmap = cache(async (projectId: string): Promise<ProjectRoadmapItem[]> => {
  return (await getPublicRoadmapForProjects([projectId])).get(projectId) ?? [];
});

export async function getPublicRelationshipsForProjects(projectIds: readonly string[]): Promise<Map<string, ProjectRelationship[]>> {
  const relationships = new Map(projectIds.map((id) => [id, [] as ProjectRelationship[]]));
  if (projectIds.length === 0) return relationships;
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select({
      sourceProjectId: schema.projectRelationships.sourceProjectId,
      kind: schema.projectRelationships.kind,
      label: schema.projectRelationships.label,
      slug: schema.projects.slug,
      name: schema.projects.name,
      tagline: schema.projects.tagline,
    })
    .from(schema.projectRelationships)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.projectRelationships.targetProjectId))
    // A public edge to a hidden target would leak the target: the relationship is
    // only addressable when BOTH the edge and the target project are public ([REL-5]).
    .where(
      and(
        inArray(schema.projectRelationships.sourceProjectId, [...projectIds]),
        eq(schema.projectRelationships.isPublic, true),
        eq(schema.projects.visibility, "public"),
        isNotNull(schema.projects.publishedAt),
        isNull(schema.projects.deletedAt),
        ...demoConditions(),
      ),
    )
    .orderBy(asc(schema.projectRelationships.sourceProjectId), asc(schema.projectRelationships.sortOrder));
  for (const row of rows) {
    relationships.get(row.sourceProjectId)?.push({
      kind: row.kind,
      label: row.label,
      slug: row.slug,
      name: row.name,
      tagline: row.tagline,
    });
  }
  return relationships;
}

export const getPublicRelationships = cache(async (projectId: string): Promise<ProjectRelationship[]> => {
  return (await getPublicRelationshipsForProjects([projectId])).get(projectId) ?? [];
});

/** Slugs used by sitemap, llms.txt and .md routes; public and unlisted are addressable ([PRJ-2]). */
export const listAddressableProjects = cache(async (): Promise<Array<{ slug: string; updatedAt: Date }>> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select({ slug: schema.projects.slug, updatedAt: schema.projects.updatedAt })
    .from(schema.projects)
    .where(and(...publicConditions(), ne(schema.projects.contentOrigin, "demo")))
    .orderBy(asc(schema.projects.slug));
  return rows.map((row) => ({ slug: row.slug, updatedAt: toDate(row.updatedAt) }));
});

export interface ChangelogEntry extends ProjectRelease {
  projectSlug: string;
  projectName: string;
}

export interface ChangelogOptions {
  excludeDemo?: boolean | undefined;
}

/** Studio-wide release stream, newest first ([PUB-10]). */
export const getPublicChangelog = cache(async (limit = 30, options: ChangelogOptions = {}): Promise<ChangelogEntry[]> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const conditions: SQL[] = [
    eq(schema.projectReleases.isPublished, true),
    eq(schema.projects.visibility, "public"),
    isNotNull(schema.projects.publishedAt),
    isNull(schema.projects.deletedAt),
    ...demoConditions(),
  ];
  if (options.excludeDemo) conditions.push(ne(schema.projects.contentOrigin, "demo"));
  const rows = await db
    .select({
      release: schema.projectReleases,
      projectSlug: schema.projects.slug,
      projectName: schema.projects.name,
    })
    .from(schema.projectReleases)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.projectReleases.projectId))
    .where(and(...conditions))
    .orderBy(desc(schema.projectReleases.releasedAt))
    .limit(limit);
  return rows.map(({ release, projectSlug, projectName }) => ({
    id: release.id,
    version: release.version,
    title: release.title,
    bodyMarkdown: release.bodyMarkdown,
    added: parseJsonColumn(stringArraySchema, release.addedJson, []),
    changed: parseJsonColumn(stringArraySchema, release.changedJson, []),
    fixed: parseJsonColumn(stringArraySchema, release.fixedJson, []),
    security: parseJsonColumn(stringArraySchema, release.securityJson, []),
    breaking: parseJsonColumn(stringArraySchema, release.breakingJson, []),
    isPrerelease: release.isPrerelease,
    releasedAt: toDate(release.releasedAt),
    projectSlug,
    projectName,
  }));
});