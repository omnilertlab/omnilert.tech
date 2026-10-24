import { z } from "zod";

/** Zod contracts for every *_json column read by the public read model (DB-3). */

export const socialLinksSchema = z.record(z.string().url());
export type SocialLinks = z.infer<typeof socialLinksSchema>;

export const featureFlagsSchema = z.record(z.boolean());
export type FeatureFlags = z.infer<typeof featureFlagsSchema>;

export const seoDefaultsSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  ogImage: z.string().optional(),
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
  href: z.string(),
  kind: z.string().optional(),
});
export const linksSchema = z.array(linkSchema);
export type LinkItem = z.infer<typeof linkSchema>;

export const languageSchema = z.object({
  name: z.string(),
  bytes: z.number().nonnegative(),
  percentage: z.number().min(0).max(100),
});
export const languagesSchema = z.array(languageSchema);
export type LanguageStat = z.infer<typeof languageSchema>;

export const architectureSchema = z.object({
  summary: z.string().optional(),
  mermaid: z.string().optional(),
  layers: z.array(z.object({ name: z.string(), description: z.string() })).default([]),
});
export type Architecture = z.infer<typeof architectureSchema>;

export const customMetricsSchema = z.record(z.union([z.string(), z.number()]));
export type CustomMetrics = z.infer<typeof customMetricsSchema>;

export const demoSpecSchema = z.object({
  kind: z.string().optional(),
  url: z.string().optional(),
  steps: z.array(z.object({ title: z.string(), detail: z.string() })).default([]),
});
export type DemoSpec = z.infer<typeof demoSpecSchema>;

export const weeklyCommitsSchema = z.array(z.number().nonnegative()).length(12);
export const stringArraySchema = z.array(z.string());
