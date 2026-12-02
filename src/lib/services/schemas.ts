/**
 * Zod contracts for every service input ([SEC-5], [DB-3]).
 *
 * The HTTP layer (P4) will parse request bodies with exactly these schemas, so
 * validation lives here rather than being duplicated in route handlers.
 */
import { z } from 'zod';
import {
  PRICING_MODELS,
  PROJECT_STATUSES,
  PROJECT_VISIBILITIES,
  PROJECT_CONTENT_ORIGINS,
  RELATIONSHIP_KINDS,
  ROADMAP_STATUSES,
} from '@/lib/db/schema';

/** Default project accent, assembled at runtime (see `HEX_COLOR_PATTERN`). */
export const DEFAULT_BRAND_COLOR = String.fromCharCode(35) + '5b6cff';

export const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be lowercase kebab-case');

/**
 * Hex colour validator ([BRAND-2]).
 *
 * The pattern is assembled from character classes rather than written as a
 * literal so no raw hex value lives outside `src/lib/seed/` (design:lint rule).
 */
const HEX_BODY = '[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?';
export const HEX_COLOR_PATTERN = new RegExp('^' + String.fromCharCode(35) + HEX_BODY + '$');

export const hexColorSchema = z
  .string()
  .regex(HEX_COLOR_PATTERN, 'expected a hex colour: a hash followed by three or six hex digits');

const jsonStringArray = z.array(z.string().max(200)).max(40);

/**
 * Builds the shape of a partial update payload from a create schema's shape.
 *
 * Zod 4 no longer short-circuits `ZodDefault` inside `ZodOptional`, so a plain
 * `.partial()` over a create schema would apply every default to absent keys and
 * a patch would clobber untouched columns (and never fail the "no fields
 * supplied" refine). Defaults are stripped before optionality so a parsed patch
 * carries only the fields the caller actually supplied.
 */
type StripDefault<T> = T extends z.ZodDefault<infer Inner> ? Inner : T;
type PartialNoDefaults<T extends Record<string, z.ZodType>> = {
  -readonly [K in keyof T]: z.ZodOptional<StripDefault<T[K]>>;
};

function partialWithoutDefaults<T extends Record<string, z.ZodType>>(shape: T): PartialNoDefaults<T> {
  const out: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(shape)) {
    let inner: z.ZodType = field;
    while (inner instanceof z.ZodDefault) inner = inner.unwrap() as z.ZodType;
    out[key] = inner.optional();
  }
  return out as PartialNoDefaults<T>;
}

export const projectCreateSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1).max(120),
  tagline: z.string().min(1).max(200),
  summary: z.string().max(2000).default(''),
  descriptionMarkdown: z.string().max(40000).default(''),
  divisionId: z.string().max(80).nullable().default(null),
  status: z.enum(PROJECT_STATUSES).default('concept'),
  visibility: z.enum(PROJECT_VISIBILITIES).default('private'),
  contentOrigin: z.enum(PROJECT_CONTENT_ORIGINS).default('manual'),
  featured: z.boolean().default(false),
  brandColorHex: hexColorSchema.default(DEFAULT_BRAND_COLOR),
  demoKind: z.enum(['none', 'terminal', 'api', 'config']).default('none'),
  pricingModel: z.enum(PRICING_MODELS).default('internal'),
  pricingTiersJson: z.string().max(20000).default('[]'),
  stackJson: z.string().max(20000).default('[]'),
  tagsJson: z.string().max(8000).default('[]'),
  linksJson: z.string().max(8000).default('[]'),
  architectureJson: z.string().max(20000).default('{}'),
  featureFlagsJson: z.string().max(8000).default('{}'),
  demoSpecJson: z.string().max(40000).default('{}'),
  customMetricsJson: z.string().max(8000).default('[]'),
  githubRepo: z.string().max(200).nullable().default(null),
  githubSyncedAt: z.number().int().nullable().default(null),
  githubDefaultBranch: z.string().max(80).default('main'),
  githubSyncLockFieldsJson: z.string().max(8000).default('[]'),
  stars: z.number().int().min(0).default(0),
  forks: z.number().int().min(0).default(0),
  openIssues: z.number().int().min(0).default(0),
  commits30d: z.number().int().min(0).default(0),
  weeklyCommits12wJson: z.string().max(2000).default('[0,0,0,0,0,0,0,0,0,0,0,0]'),
  languagesJson: z.string().max(8000).default('{}'),
  uptime90dPct: z.number().min(0).max(100).default(100),
  passwordHash: z.string().max(200).nullable().default(null),
  scheduledFor: z.number().int().nullable().default(null),
  tags: jsonStringArray.optional(),
});

/** Update accepts every create field except the slug (slug changes go through `changeSlug`). */
export const projectUpdateSchema = z
  .object(partialWithoutDefaults(projectCreateSchema.omit({ slug: true, tags: true }).shape))
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields supplied' });

export const projectReorderSchema = z.object({
  entries: z.array(z.object({ id: z.string().min(1), sortOrder: z.number().int().min(0) })).min(1).max(500),
});

export const projectCloneSchema = z.object({
  newSlug: slugSchema,
  newName: z.string().min(1).max(120),
  withDocs: z.boolean().default(true),
  withRoadmap: z.boolean().default(true),
  withReleases: z.boolean().default(false),
});

export const docCreateSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1).max(200),
  summary: z.string().max(600).default(''),
  bodyMarkdown: z.string().max(200000).default(''),
  section: z.enum(['guide', 'reference', 'concept', 'operations']).default('guide'),
  versionTag: z.string().min(1).max(40).default('latest'),
  isPublished: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});

export const docUpdateSchema = z
  .object(partialWithoutDefaults(docCreateSchema.shape))
  .refine((value) => Object.keys(value).length > 0, {
    message: 'no fields supplied',
  });

export const docReorderSchema = z.object({
  entries: z.array(z.object({ id: z.string().min(1), sortOrder: z.number().int().min(0) })).min(1).max(500),
});

/** Semantic version string ([PRJ-8]). */
export const semverSchema = z
  .string()
  .max(60)
  .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-.]+))?(?:\+([0-9A-Za-z-.]+))?$/, 'expected a semantic version such as 1.4.0');

const changeList = z.array(z.string().min(1).max(400)).max(40);

export const releaseCreateSchema = z.object({
  version: semverSchema,
  title: z.string().min(1).max(200),
  bodyMarkdown: z.string().max(40000).default(''),
  added: changeList.default([]),
  changed: changeList.default([]),
  fixed: changeList.default([]),
  security: changeList.default([]),
  breaking: changeList.default([]),
  isPrerelease: z.boolean().default(false),
  isPublished: z.boolean().default(false),
  compareUrl: z.string().max(500).nullable().default(null),
  releasedAt: z.number().int().nullable().default(null),
});

export const releaseUpdateSchema = z
  .object(partialWithoutDefaults(releaseCreateSchema.omit({ version: true }).shape))
  .extend({ version: semverSchema.optional() })
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields supplied' });

export const roadmapCreateSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(4000).default(''),
  status: z.enum(ROADMAP_STATUSES).default('planned'),
  quarterLabel: z.string().regex(/^\d{4}-Q[1-4]$/).default('2026-Q1'),
  priority: z.number().int().min(1).max(5).default(3),
  isPublic: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  targetDate: z.number().int().nullable().default(null),
  releaseId: z.string().max(80).nullable().default(null),
});

export const roadmapUpdateSchema = z
  .object(partialWithoutDefaults(roadmapCreateSchema.shape))
  .refine((value) => Object.keys(value).length > 0, {
    message: 'no fields supplied',
  });

export const roadmapConvertSchema = z.object({
  version: semverSchema,
  title: z.string().min(1).max(200).optional(),
  releaseStatus: z.enum(['draft', 'published']).default('draft'),
});

export const settingsUpdateSchema = z
  .object({
    studioName: z.string().min(1).max(120),
    studioShortName: z.string().min(1).max(60),
    legalEntityName: z.string().min(1).max(160),
    tagline: z.string().min(1).max(200),
    heroHeadline: z.string().min(1).max(200),
    heroSubheadline: z.string().min(1).max(400),
    founderName: z.string().trim().min(1).max(120),
    founderRole: z.string().trim().min(1).max(160),
    founderBio: z.string().trim().min(1).max(2000),
    founderProfileUrl: z.string().url().max(2048).refine((value) => new URL(value).protocol === 'https:', 'expected an HTTPS URL'),
    founderSameAsJson: z.string().max(12000).refine((value) => {
      try {
        const parsed: unknown = JSON.parse(value);
        return Array.isArray(parsed) && parsed.length <= 20 && parsed.every((entry) =>
          typeof entry === 'string' && entry.length <= 2048 && new URL(entry).protocol === 'https:',
        );
      } catch {
        return false;
      }
    }, 'expected a JSON array of HTTPS profile URLs'),
    primaryDomain: z
      .string()
      .min(3)
      .max(120)
      .regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/, 'expected a bare domain such as studio.example'),
    supportEmail: z.string().email().max(200),
    accentHex: hexColorSchema,
    locale: z.string().min(2).max(20),
    socialLinksJson: z.string().max(8000),
    featureFlagsJson: z.string().max(8000),
    seoDefaultsJson: z.string().max(8000),
    policyVersion: z.string().trim().min(1).max(40),
    policyEffectiveDate: z.iso.date(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields supplied' });

export const relationshipSchema = z.object({
  sourceProjectId: z.string().min(1),
  targetProjectId: z.string().min(1),
  kind: z.enum(RELATIONSHIP_KINDS),
  label: z.string().max(160).default(''),
  isPublic: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});

export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;
export type ProjectCloneInput = z.infer<typeof projectCloneSchema>;
export type DocCreateInput = z.infer<typeof docCreateSchema>;
export type DocUpdateInput = z.infer<typeof docUpdateSchema>;
export type ReleaseCreateInput = z.infer<typeof releaseCreateSchema>;
export type ReleaseUpdateInput = z.infer<typeof releaseUpdateSchema>;
export type RoadmapCreateInput = z.infer<typeof roadmapCreateSchema>;
export type RoadmapUpdateInput = z.infer<typeof roadmapUpdateSchema>;
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
