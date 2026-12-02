/**
 * Zod schemas for every `*_json` column ([DB-3]).
 *
 * Writes validate against these schemas before serialising; reads parse through
 * them and fall back to the documented default instead of throwing, so one
 * corrupted row can never crash a page render.
 */
import { z } from 'zod';

/** `site_settings.social_links_json`: [{ label, url, kind? }] */
export const socialLinkSchema = z.object({
  label: z.string().min(1).max(60),
  url: z.string().url().max(2048),
  kind: z.string().max(40).optional(),
});
export type SocialLink = z.infer<typeof socialLinkSchema>;
export const socialLinksSchema = z.array(socialLinkSchema).max(20);

/** `*_json`: flat boolean feature flags. */
export const featureFlagsSchema = z.record(z.string().max(48), z.boolean());
export type FeatureFlags = z.infer<typeof featureFlagsSchema>;

/** `site_settings.seo_defaults_json`. */
export const seoDefaultsSchema = z.object({
  titleTemplate: z.string().max(120).optional(),
  title: z.string().max(160).optional(),
  description: z.string().max(400).optional(),
  defaultDescription: z.string().max(400).optional(),
  ogImage: z.string().max(2048).optional(),
  ogImageAlt: z.string().max(240).optional(),
  twitterCard: z.string().max(40).optional(),
  twitterHandle: z.string().max(40).optional(),
  noindex: z.boolean().optional(),
  keywords: z.array(z.string().max(80)).max(20).optional(),
});
export type SeoDefaults = z.infer<typeof seoDefaultsSchema>;

const demoLineSchema = z.object({
  text: z.string().max(400),
  tone: z.enum(['default', 'muted', 'success', 'danger', 'accent']).optional(),
});

/** `site_settings.founder_same_as_json`: profile URLs for the founder entity. */
export const founderSameAsSchema = z.array(z.string().url().max(2048)).max(10);

/** `projects.demo_spec_json` ([PRJ-11]): discriminated by `kind`. */
export const demoSpecSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({
    kind: z.literal('terminal'),
    title: z.string().max(120).optional(),
    prompt: z.string().max(400).optional(),
    lines: z.array(demoLineSchema).max(60),
  }),
  z.object({
    kind: z.literal('api'),
    title: z.string().max(120).optional(),
    endpoints: z
      .array(
        z.object({
          method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
          path: z.string().max(200),
          description: z.string().max(400).optional(),
          response: z.unknown(),
        }),
      )
      .max(12),
  }),
  z.object({
    kind: z.literal('config'),
    title: z.string().max(120).optional(),
    controls: z
      .array(
        z.object({
          key: z.string().min(1).max(40),
          label: z.string().max(120),
          type: z.enum(['range', 'select', 'toggle', 'text']),
          min: z.number().optional(),
          max: z.number().optional(),
          options: z.array(z.string().max(60)).optional(),
          defaultValue: z.union([z.string(), z.number(), z.boolean()]).optional(),
        }),
      )
      .max(12),
    template: z.string().max(2000),
  }),
]);
export type DemoSpec = z.infer<typeof demoSpecSchema>;

/** `projects.pricing_tiers_json` ([PRJ-12]). */
export const pricingTierSchema = z.object({
  name: z.string().min(1).max(60),
  priceUsd: z.number().min(0).max(1_000_000).nullable(),
  cadence: z.enum(['month', 'year', 'forever', 'one_time']),
  features: z.array(z.string().max(160)).max(20),
});
export type PricingTier = z.infer<typeof pricingTierSchema>;
export const pricingTiersSchema = z.array(pricingTierSchema).max(8);

/** `projects.stack_json`. */
export const stackEntrySchema = z.object({
  name: z.string().min(1).max(60),
  version: z.string().max(40),
  role: z.string().max(80),
});
export const stackSchema = z.array(stackEntrySchema).max(30);
export type StackEntry = z.infer<typeof stackEntrySchema>;

/** `projects.tags_json`. */
export const tagsSchema = z.array(z.string().min(1).max(40)).max(24);

/** `projects.links_json`. */
export const projectLinkSchema = z.object({
  label: z.string().min(1).max(60),
  url: z.string().max(2048),
  kind: z.enum(['repo', 'site', 'docs', 'demo']),
});
export const projectLinksSchema = z.array(projectLinkSchema).max(12);

/** `projects.architecture_json`. */
export const architectureSchema = z.object({
  nodes: z.array(z.string().max(60)).max(24),
  edges: z
    .array(z.object({ from: z.string().max(60), to: z.string().max(60), label: z.string().max(80).optional() }))
    .max(48),
  summary: z.string().max(600),
});
export type Architecture = z.infer<typeof architectureSchema>;

/** `projects.custom_metrics_json` ([PRJ-10]). */
export const customMetricSchema = z.object({
  key: z.string().min(1).max(40),
  label: z.string().min(1).max(80),
  value: z.number().finite(),
  unit: z.string().max(24),
  isPublic: z.boolean(),
});
export const customMetricsSchema = z.array(customMetricSchema).max(8);
export type CustomMetric = z.infer<typeof customMetricSchema>;

/** `projects.github_sync_lock_fields_json` ([PRJ-13]). */
export const githubSyncLockFieldsSchema = z.array(z.string().max(60)).max(40);

/** `projects.weekly_commits_12w_json`: exactly 12 non-negative integers. */
export const weeklyCommits12wSchema = z.array(z.number().int().min(0).max(100000)).length(12);

/** `projects.languages_json`: language name -> byte count. */
export const languagesSchema = z.record(z.string().max(40), z.number().min(0));

/** `project_releases.*_json`: categorised change lists ([PRJ-8]). */
export const releaseChangeListSchema = z.array(z.string().max(400)).max(40);

/** `api_tokens.scopes_json`. */
export const apiTokenScopesSchema = z.array(z.enum(['read', 'write', 'publish', 'admin'])).max(4);

/** `pending_proposals.before_json` / `proposed_json`. */
export const proposalPayloadSchema = z.record(z.string(), z.unknown());

/** `api_tokens.allowed_project_ids_json`: the projects a token may read ([AGT-9]). */
export const apiTokenProjectIdsSchema = z.array(z.string().min(1).max(64)).max(200);

/** `webhooks_outbound.events_json`. */
export const webhookEventsSchema = z.array(z.string().max(60)).max(24);

/** Free-form JSON object columns (payloads, headers, snapshots, audit diffs). */
export const jsonObjectSchema = z.record(z.string(), z.unknown());

/** `analytics_rollups.referrers_json` / `countries_json`. */
export const analyticsBreakdownSchema = z.record(z.string().max(80), z.number().min(0));

/**
 * Registry: every `*_json` column maps to its schema and its documented default.
 * `parseJsonColumn()` in `src/lib/db/json.ts` consumes this map, so adding a
 * column means adding one entry here and nothing else.
 */
/**
 * Hashed recovery codes ([SEC-2]): an array of 64-character SHA-256 hex digests.
 * The plaintext codes are never stored, so the column only ever holds hashes;
 * a corrupt or legacy value falls back to an empty set, which forces re-enrolment
 * rather than silently accepting an unverifiable code.
 */
export const recoveryCodeHashesSchema = z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(32);

export const JSON_COLUMN_SCHEMAS = {
  recovery_codes_json: { schema: recoveryCodeHashesSchema, fallback: [] },
  social_links_json: { schema: socialLinksSchema, fallback: [] },
  founder_same_as_json: { schema: founderSameAsSchema, fallback: [] },
  feature_flags_json: { schema: featureFlagsSchema, fallback: {} },
  seo_defaults_json: { schema: seoDefaultsSchema, fallback: {} },
  demo_spec_json: { schema: z.union([demoSpecSchema, jsonObjectSchema]), fallback: { kind: 'none' } },
  pricing_tiers_json: { schema: pricingTiersSchema, fallback: [] },
  stack_json: { schema: stackSchema, fallback: [] },
  tags_json: { schema: tagsSchema, fallback: [] },
  links_json: { schema: projectLinksSchema, fallback: [] },
  architecture_json: { schema: architectureSchema, fallback: { nodes: [], edges: [], summary: '' } },
  custom_metrics_json: { schema: customMetricsSchema, fallback: [] },
  github_sync_lock_fields_json: { schema: githubSyncLockFieldsSchema, fallback: [] },
  weekly_commits_12w_json: { schema: weeklyCommits12wSchema, fallback: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  languages_json: { schema: languagesSchema, fallback: {} },
  added_json: { schema: releaseChangeListSchema, fallback: [] },
  changed_json: { schema: releaseChangeListSchema, fallback: [] },
  fixed_json: { schema: releaseChangeListSchema, fallback: [] },
  security_json: { schema: releaseChangeListSchema, fallback: [] },
  breaking_json: { schema: releaseChangeListSchema, fallback: [] },
  scopes_json: { schema: apiTokenScopesSchema, fallback: [] },
  allowed_project_ids_json: { schema: apiTokenProjectIdsSchema, fallback: [] },
  before_json: { schema: jsonObjectSchema, fallback: {} },
  proposed_json: { schema: jsonObjectSchema, fallback: {} },
  after_json: { schema: jsonObjectSchema, fallback: {} },
  metadata_json: { schema: jsonObjectSchema, fallback: {} },
  snapshot_json: { schema: jsonObjectSchema, fallback: {} },
  events_json: { schema: webhookEventsSchema, fallback: [] },
  payload_json: { schema: jsonObjectSchema, fallback: {} },
  request_headers_json: { schema: jsonObjectSchema, fallback: {} },
  request_json: { schema: jsonObjectSchema, fallback: {} },
  response_json: { schema: jsonObjectSchema, fallback: {} },
  referrers_json: { schema: analyticsBreakdownSchema, fallback: {} },
  countries_json: { schema: analyticsBreakdownSchema, fallback: {} },
} as const;

/** Names of every registered JSON column (used by the schema-parity test). */
export const JSON_COLUMN_NAMES = Object.keys(JSON_COLUMN_SCHEMAS) as readonly string[];

/** Write-side validation helper: throws on invalid payloads ([DB-3]). */
export type JsonColumnName = keyof typeof JSON_COLUMN_SCHEMAS;