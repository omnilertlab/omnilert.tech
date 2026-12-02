/**
 * Default studio profile ([BRAND-2]).
 *
 * This module is the ONLY place the seeded brand strings live; every surface
 * reads them from `site_settings` via `src/lib/data/`. Mutating the table
 * rebrands the platform without touching code ([BRAND-3]).
 */
import type { NewSiteSettingsRow } from '@/lib/db/schema';
import type { NewDivisionRow } from '@/lib/db/schema';

export const STUDIO_PROFILE = {
  studioName: 'Omnilert Lab',
  studioShortName: 'Omnilert',
  legalEntityName: 'Omnilert Lab',
  tagline: 'Software by Mehrshad Hamavandy, built in the open with clear engineering decisions.',
  heroHeadline: 'I build useful software and show how it works.',
  heroSubheadline:
    'Omnilert Lab is Mehrshad Hamavandy’s engineering workspace for production-minded web platforms, tools and documented source code.',
  founderName: 'Mehrshad Hamavandy',
  founderRole: 'Founder & software developer',
  founderBio:
    'Mehrshad Hamavandy founded Omnilert Lab and builds its software platform. The work focuses on clear interfaces, durable data models, accessible systems and source code that explains its decisions.',
  founderProfileUrl: 'https://github.com/omnilertlab',
  founderSameAs: ['https://github.com/omnilertlab'],
  primaryDomain: 'omnilertlab.com',
  supportEmail: 'owner@omnilertlab.com',
  accentHex: '#2854d9',
  locale: 'en-US',
  policyVersion: '1.0',
  policyEffectiveDate: '2026-11-28',
  socialLinks: [
    { label: 'GitHub', url: 'https://github.com/omnilertlab', kind: 'github' },
    { label: 'RSS', url: '/changelog', kind: 'rss' },
  ],
  featureFlags: {
    publicSiteEnabled: true,
    adminConsoleEnabled: true,
    docsEnabled: true,
    roadmapEnabled: true,
    releasesEnabled: true,
    analyticsEnabled: false,
    githubSyncEnabled: true,
    showDemoContent: false,
  },
  seoDefaults: {
    titleTemplate: '%s · Omnilert Lab',
    title: 'Omnilert Lab — software by Mehrshad Hamavandy',
    description:
      'Omnilert Lab is Mehrshad Hamavandy’s engineering workspace: production-minded web platforms, useful developer tools and documented source code.',
    ogImageAlt: 'Omnilert Lab — Mehrshad Hamavandy, founder and software developer',
    twitterCard: 'summary_large_image',
    keywords: ['Mehrshad Hamavandy', 'Omnilert Lab', 'software developer', 'Next.js', 'TypeScript'],
  },
} as const;

export interface SeedDivision {
  readonly slug: string;
  readonly name: string;
  readonly shortName: string;
  readonly tagline: string;
  readonly description: string;
  readonly accentHex: string;
  readonly icon: string;
  readonly sortOrder: number;
}

/** Four public divisions used by the seeded portfolio. */
/**
 * Ink drawn on top of a project brand colour ([AI-4]).
 *
 * Lives here because this module is the only place raw colour literals are
 * allowed; the copilot's generated monogram logo reads it instead of hard-coding
 * a hex value in `src/lib/ai/`.
 */
export const SEED_LOGO_INK = '#ffffff';

/**
 * Default owner address for a zero-environment install ([SEC-2], [CFG-2]).
 *
 * Derived from the studio profile so the seeded owner account and the
 * `ADMIN_EMAIL` configuration default can never disagree: config imports this,
 * the seed reads the resolved config back.
 */
export function defaultOwnerEmail(): string {
  return 'owner@' + STUDIO_PROFILE.primaryDomain;
}

export const SEED_DIVISIONS: readonly SeedDivision[] = [
  {
    slug: 'infrastructure',
    name: 'Developer Infrastructure',
    shortName: 'Infrastructure',
    tagline: 'Storage, messaging and evaluation primitives that hold up under load',
    description:
      'Durable primitives for teams that ship: queueing, storage engines and evaluation harnesses with explicit failure modes and measured throughput.',
    accentHex: '#2563eb',
    icon: 'server',
    sortOrder: 1,
  },
  {
    slug: 'applied-ai',
    name: 'Applied AI Systems',
    shortName: 'Applied AI',
    tagline: 'Evaluation-first AI systems with auditable cost and latency',
    description:
      'Retrieval, evaluation and agent runtimes built around measurement: every model call is traced, budgeted and regression-tested.',
    accentHex: '#7c3aed',
    icon: 'sparkles',
    sortOrder: 2,
  },
  {
    slug: 'product',
    name: 'Product & Interfaces',
    shortName: 'Product',
    tagline: 'Interface systems with typographic discipline',
    description:
      'Component foundations and interaction patterns that stay legible, keyboard-first and accessible across every viewport.',
    accentHex: '#0d9488',
    icon: 'layout-grid',
    sortOrder: 3,
  },
  {
    slug: 'operations',
    name: 'Operations & Analytics',
    shortName: 'Operations',
    tagline: 'Observability and privacy-respecting measurement',
    description:
      'Operational tooling that answers "is it healthy?" without collecting personal data: cookieless analytics, digests and status automation.',
    accentHex: '#b45309',
    icon: 'activity',
    sortOrder: 4,
  },
];

/** Builds the `site_settings` row for a seed run. */
export function buildSiteSettingsRow(id: string, now: number): NewSiteSettingsRow {
  return {
    id,
    studioName: STUDIO_PROFILE.studioName,
    studioShortName: STUDIO_PROFILE.studioShortName,
    legalEntityName: STUDIO_PROFILE.legalEntityName,
    tagline: STUDIO_PROFILE.tagline,
    heroHeadline: STUDIO_PROFILE.heroHeadline,
    heroSubheadline: STUDIO_PROFILE.heroSubheadline,
    founderName: STUDIO_PROFILE.founderName,
    founderRole: STUDIO_PROFILE.founderRole,
    founderBio: STUDIO_PROFILE.founderBio,
    founderProfileUrl: STUDIO_PROFILE.founderProfileUrl,
    founderSameAsJson: JSON.stringify(STUDIO_PROFILE.founderSameAs),
    primaryDomain: STUDIO_PROFILE.primaryDomain,
    supportEmail: STUDIO_PROFILE.supportEmail,
    accentHex: STUDIO_PROFILE.accentHex,
    locale: STUDIO_PROFILE.locale,
    policyVersion: STUDIO_PROFILE.policyVersion,
    policyEffectiveDate: STUDIO_PROFILE.policyEffectiveDate,
    socialLinksJson: JSON.stringify(STUDIO_PROFILE.socialLinks),
    featureFlagsJson: JSON.stringify(STUDIO_PROFILE.featureFlags),
    seoDefaultsJson: JSON.stringify(STUDIO_PROFILE.seoDefaults),
    createdAt: now,
    updatedAt: now,
  };
}

/** Builds one `divisions` row for a seed run. */
export function buildDivisionRow(id: string, division: SeedDivision, now: number): NewDivisionRow {
  return {
    id,
    slug: division.slug,
    name: division.name,
    shortName: division.shortName,
    tagline: division.tagline,
    description: division.description,
    accentHex: division.accentHex,
    icon: division.icon,
    sortOrder: division.sortOrder,
    isPublic: true,
    createdAt: now,
    updatedAt: now,
  };
}