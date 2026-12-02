import { z } from "zod";

/** Zod contracts for every *_json column read by the public read model (DB-3). */

export const socialLinksSchema = z.array(z.object({
  label: z.string(),
  url: z.string().url(),
  kind: z.string().optional(),
}));
export type SocialLinks = z.infer<typeof socialLinksSchema>;

export const featureFlagsSchema = z.record(z.string(), z.boolean());
export type FeatureFlags = z.infer<typeof featureFlagsSchema>;

export const seoDefaultsSchema = z.object({
  title: z.string().optional(),
  titleTemplate: z.string().optional(),
  description: z.string().optional(),
  defaultDescription: z.string().optional(),
  ogImage: z.string().optional(),
  ogImageAlt: z.string().optional(),
  twitterCard: z.string().optional(),
  twitterHandle: z.string().optional(),
  noindex: z.boolean().optional(),
  keywords: z.array(z.string()).optional(),
});
export type SeoDefaults = z.infer<typeof seoDefaultsSchema>;

export const pricingTierSchema = z.object({
  name: z.string(),
  price: z.string(),
  cadence: z.string().optional(),
  description: z.string().optional(),
  features: z.array(z.string()).default([]),
  highlighted: z.boolean().optional(),
});
export const pricingTiersSchema = z.array(pricingTierSchema);
export type PricingTier = z.infer<typeof pricingTierSchema>;

export const linkSchema = z.object({
  label: z.string(),
  href: z.string().optional(),
  url: z.string().optional(),
  kind: z.string().optional(),
}).refine((link) => Boolean(link.href || link.url)).transform((link) => ({
  label: link.label,
  href: (link.href ?? link.url) as string,
  ...(link.kind ? { kind: link.kind } : {}),
}));
export const linksSchema = z.array(linkSchema);
export type LinkItem = z.infer<typeof linkSchema>;

export const languageSchema = z.object({
  name: z.string(),
  bytes: z.number().nonnegative(),
  percentage: z.number().min(0).max(100),
});
export type LanguageStat = z.infer<typeof languageSchema>;

const languageRecordSchema = z.record(z.string(), z.number().min(0)).transform((map) => {
  const total = Object.values(map).reduce((sum, bytes) => sum + bytes, 0);
  return Object.entries(map).map(([name, bytes]) => ({
    name,
    bytes,
    percentage: total > 0 ? Math.round((bytes / total) * 100) : 0,
  }));
});

/**
 * Union contract ([AUD-DAT-11]): accepts either the database column shape
 * (`Record<string, number>` of language -> bytes) or the already-normalised
 * `LanguageStat[]`, transforming both into `LanguageStat[]`.
 */
export const languagesSchema = z.union([languageRecordSchema, z.array(languageSchema)]);

/**
 * Re-exported from the canonical column contract in `src/lib/schemas/json.ts`.
 *
 * This module used to declare its own copy describing `layers`/`mermaid`, which
 * the seed never wrote: every stored `{nodes, edges, summary}` therefore parsed to
 * an empty object, `hasArchitectureDiagram` was always false, and no project page
 * rendered an architecture diagram while the health score silently lost its
 * architecture bonus. One definition, imported, cannot drift again (AD-60).
 */
export { architectureSchema, type Architecture } from "@/lib/schemas/json";
export { stackSchema, type StackEntry } from "@/lib/schemas/json";
/**
 * Custom KPI tiles ([PRJ-10]).
 *
 * Same lesson as the architecture schema above (AD-60): the stored column is an
 * array of tile objects, so the locally invented record schema parsed every row
 * to `{}` and no project page ever showed its KPI tiles. One definition, imported.
 */
export { customMetricsSchema, type CustomMetric } from "@/lib/schemas/json";
export type CustomMetrics = readonly import("@/lib/schemas/json").CustomMetric[];

export { demoSpecSchema, type DemoSpec } from "@/lib/schemas/json";

export const weeklyCommitsSchema = z.array(z.number().nonnegative()).length(12);
export const stringArraySchema = z.array(z.string());