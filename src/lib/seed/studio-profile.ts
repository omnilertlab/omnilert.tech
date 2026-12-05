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
  studioName: 'OmniLertLab',
  studioShortName: 'OmniLertLab',
  legalEntityName: 'OmniLertLab',
  tagline: 'Independent software lab — documented in the open.',
  heroHeadline: 'Software that ships, documented in the open.',
  heroSubheadline:
    'OmniLertLab is an independent software lab building production-minded web platforms, APIs and tools — with the engineering record public.',
  founderName: 'Mehrshad Hamavandy',
  founderRole: 'Founder & software developer',
  founderBio:
    'Mehrshad Hamavandy founded OmniLertLab and builds its software platform. The work focuses on clear interfaces, durable data models, accessible systems and source code that explains its decisions.',
  founderProfileUrl: 'https://github.com/omnilertlab',
  // AD-84: Person sameAs carries the two verified founder profiles only.
  // LinkedIn was missing; omnilert.tech is the lab's own site, not a profile
  // of the person, so it does not belong here.
  founderSameAs: ['https://www.linkedin.com/in/mehrshud', 'https://github.com/omnilertlab'],
  primaryDomain: 'omnilert.tech',
  supportEmail: 'hi@omnilert.tech',
  accentHex: '#fc1c46',
  locale: 'en-US',
  policyVersion: '1.0',
  policyEffectiveDate: '2026-11-28',
  socialLinks: [
    { label: 'GitHub', url: 'https://github.com/omnilertlab', kind: 'github' },
    // AD-84: the LinkedIn Company Page (created + finished 5 Dec 2026,
    // verified live) feeds Organization sameAs. socialLinks is not rendered
    // in any public UI surface; this changes JSON-LD only.
    { label: 'LinkedIn', url: 'https://www.linkedin.com/company/omnilertlab', kind: 'linkedin' },
    // No RSS entry: the old relative '/changelog' URL failed
    // socialLinksSchema (z.string().url()), so parseJsonColumn fell back to
    // [] and the Organization silently lost ALL of sameAs — including GitHub.
    // socialLinks is profiles-only; the changelog is reachable via nav.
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
    titleTemplate: '%s · OmniLertLab',
    title: 'OmniLertLab — Software by Mehrshad Hamavandy',
    description:
      'OmniLertLab is an independent software lab: production-minded web platforms, compliance APIs, trust tooling and documented source code — founded by Mehrshad Hamavandy.',
    ogImageAlt: 'OmniLertLab — Mehrshad Hamavandy, founder and software developer',
    twitterCard: 'summary_large_image',
    keywords: ['Mehrshad Hamavandy', 'OmniLertLab', 'software developer', 'Next.js', 'TypeScript'],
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

/** Six public divisions used by the seeded portfolio. */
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
    slug: 'apis',
    name: 'APIs & Compliance',
    shortName: 'APIs',
    tagline: 'Compliance and validation APIs that answer in milliseconds.',
    description:
      'Compliance and validation APIs on the edge: sanctions screening, VAT and IBAN checks, served from Cloudflare Workers with paid access via x402.',
    accentHex: '#ffffff',
    icon: 'server',
    sortOrder: 1,
  },
  {
    slug: 'trust',
    name: 'Trust & Verification',
    shortName: 'Trust',
    tagline: 'Allow-lists and verification for the MCP ecosystem.',
    description:
      'Allow-lists and verification for the MCP ecosystem: a live registry of verified servers and a license-gated lockfile for CI.',
    accentHex: '#cccccc',
    icon: 'shield-check',
    sortOrder: 2,
  },
  {
    slug: 'data',
    name: 'Data & Discovery',
    shortName: 'Data',
    tagline: 'Public-data actors that turn official sources into structured feeds.',
    description:
      'Public-data actors that turn official sources into structured feeds: EU tenders, drug labels, clinical trials and the Federal Register.',
    accentHex: '#cccccc',
    icon: 'database',
    sortOrder: 3,
  },
  {
    slug: 'games',
    name: 'Games & Interactive',
    shortName: 'Games',
    tagline: 'Plugins and tools for Minecraft and FiveM servers.',
    description:
      'Plugins and tools for Minecraft and FiveM servers: economy shops for Folia and a toolkit for QBX roleplay frameworks.',
    accentHex: '#ffffff',
    icon: 'gamepad',
    sortOrder: 4,
  },
  {
    slug: 'research',
    name: 'Research & Forecasting',
    shortName: 'Research',
    tagline: 'Forecasting systems, measured in public.',
    description:
      'Forecasting systems, measured in public: an autonomous forecaster on Metaculus with its track record in the open.',
    accentHex: '#cccccc',
    icon: 'trending-up',
    sortOrder: 5,
  },
  {
    slug: 'education',
    name: 'Education Platforms',
    shortName: 'Education',
    tagline: 'Learning platforms built for real classrooms.',
    description:
      'Learning platforms built for real classrooms: a learning management system with courses, carts, assignments and certificates.',
    accentHex: '#ffffff',
    icon: 'graduation-cap',
    sortOrder: 6,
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