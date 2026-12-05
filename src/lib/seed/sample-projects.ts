/**
 * Seeded real-work portfolio (AD-80).
 *
 * Only real, verifiable OmniLertLab work is public. Every number and link in
 * this file was verified against MEMORY.md or a live source before seeding;
 * unverifiable links are omitted, not guessed. No invented metrics,
 * testimonials, stars/forks or links.
 */
import type { NewProjectRow, PricingModel, ProjectStatus, ProjectVisibility, ProjectContentOrigin } from '@/lib/db/schema';

export interface SeedProject {
  readonly slug: string;
  readonly name: string;
  readonly tagline: string;
  readonly summary: string;
  readonly divisionSlug: string;
  readonly status: ProjectStatus;
  readonly visibility: ProjectVisibility;
  readonly contentOrigin?: ProjectContentOrigin;
  readonly featured: boolean;
  readonly sortOrder: number;
  readonly brandColorHex: string;
  readonly demoKind: 'terminal' | 'api' | 'config' | 'none';
  readonly demoSpec: Record<string, unknown>;
  readonly pricingModel: PricingModel;
  readonly pricingTiers: readonly { name: string; priceUsd: number | null; cadence: string; features: readonly string[] }[];
  readonly stack: readonly { name: string; version: string; role: string }[];
  readonly tags: readonly string[];
  readonly links: readonly { label: string; url: string; kind: 'repo' | 'site' | 'docs' | 'demo' }[];
  readonly architecture: { nodes: readonly string[]; edges: readonly { from: string; to: string; label: string }[]; summary: string };
  readonly featureFlags: Record<string, boolean>;
  readonly customMetrics: readonly { key: string; label: string; value: number; unit: string; isPublic: boolean }[];
  readonly githubRepo: string | null;
  readonly stars: number;
  readonly forks: number;
  readonly openIssues: number;
  readonly commits30d: number;
  readonly weeklyCommits12w: readonly number[];
  readonly languages: Record<string, number>;
  readonly uptime90dPct: number;
  readonly publishedDaysAgo: number | null;
  readonly descriptionMarkdown: string;
}

const techStack = (entries: readonly [string, string, string][]) =>
  entries.map(([name, version, role]) => ({ name, version, role }));

const NO_METRICS: SeedProject['customMetrics'] = [];
const NO_COMMITS: SeedProject['weeklyCommits12w'] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

export const SEED_PROJECTS: readonly SeedProject[] = [
  {
    slug: 'omnilert-lab',
    name: 'OmniLertLab',
    tagline: 'A production-minded publishing and engineering platform, built in the open',
    summary:
      'The source behind this site: a Next.js platform with a database-backed CMS, reviewed GitHub imports, project documentation, releases, roadmap, search and privacy-conscious public surfaces.',
    divisionSlug: 'platform',
    status: 'in_development',
    visibility: 'public',
    contentOrigin: 'github',
    featured: true,
    sortOrder: 0,
    brandColorHex: '#ffffff',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'internal',
    pricingTiers: [],
    stack: techStack([
      ['Next.js', '15', 'App Router'],
      ['React', '19', 'interface runtime'],
      ['TypeScript', '5', 'application language'],
      ['Tailwind CSS', '3', 'design tokens'],
      ['Drizzle ORM', '0.45', 'data access'],
      ['LibSQL', 'SQLite', 'database'],
    ]),
    tags: ['nextjs', 'typescript', 'cms', 'accessibility', 'open-source'],
    links: [
      { label: 'Repository', url: 'https://github.com/omnilertlab/omnilert.tech', kind: 'repo' as const },
      { label: 'Read the case study', url: '/projects/omnilert-lab', kind: 'site' as const },
    ],
    architecture: {
      nodes: ['public-site', 'admin-console', 'services', 'libsql', 'github-sync'],
      edges: [
        { from: 'public-site', to: 'services', label: 'server reads' },
        { from: 'admin-console', to: 'services', label: 'validated writes' },
        { from: 'services', to: 'libsql', label: 'revisioned data' },
        { from: 'github-sync', to: 'services', label: 'reviewed drafts' },
      ],
      summary: 'Server-rendered public reads, validated service writes and a reviewed GitHub import boundary.',
    },
    featureFlags: { publicSite: true, githubSync: true, demo: false },
    customMetrics: [],
    githubRepo: 'omnilertlab/omnilert.tech',
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## The platform

OmniLertLab is both the name of this engineering workspace and the software that powers it. This repository contains the public site, the authenticated editing console and the service layer beneath them.

## What is implemented

- **A real content model.** Projects, documentation, releases and roadmap entries are stored in LibSQL through Drizzle. Public reads are separated from private drafts.
- **A reviewed source workflow.** GitHub repositories can be discovered and imported as drafts. Publication remains a deliberate human action.
- **Accessible public surfaces.** Keyboard navigation, visible focus, semantic landmarks, reduced-motion behavior and automated WCAG checks are part of the delivery pipeline.
- **Operational boundaries.** Strict Content Security Policy, validated API input, audit history, rate limits and explicit local drivers keep a fresh installation usable without external credentials.

## What is not claimed

Repository popularity, uptime, customer outcomes and release history are only shown when real evidence has been imported. Empty metrics stay empty rather than becoming marketing copy.`,
  },
  {
    slug: 'edge-apis',
    name: 'Edge APIs',
    tagline: 'Compliance and validation APIs that answer in milliseconds',
    summary:
      'Sanctions screening and VAT/IBAN validation served from Cloudflare Workers, with paid access via x402 micropayments and Polar subscriptions.',
    divisionSlug: 'apis',
    status: 'live',
    visibility: 'public',
    contentOrigin: 'manual',
    featured: false,
    sortOrder: 1,
    brandColorHex: '#cccccc',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'tiered_saas',
    pricingTiers: [
      { name: 'Pro', priceUsd: 15, cadence: 'month', features: ['Sanctions screening', 'VAT & IBAN checks', 'x402 micropayments'] },
      { name: 'Ultra', priceUsd: 49, cadence: 'month', features: ['Sanctions screening', 'VAT & IBAN checks', 'x402 micropayments'] },
    ],
    stack: techStack([
      ['Cloudflare Workers', '', 'edge runtime'],
      ['Hono', '4', 'HTTP framework'],
      ['TypeScript', '5', 'application language'],
      ['x402', '2', 'micropayments'],
    ]),
    tags: ['compliance', 'sanctions', 'vat', 'iban', 'x402', 'edge'],
    links: [
      { label: 'Live API', url: 'https://omnilert-compliance-api.yazduniaca.workers.dev/', kind: 'site' as const },
    ],
    architecture: {
      nodes: ['client', 'worker', 'facilitator', 'polar'],
      edges: [
        { from: 'client', to: 'worker', label: 'HTTPS' },
        { from: 'worker', to: 'facilitator', label: 'x402 verify' },
        { from: 'worker', to: 'polar', label: 'subscription' },
      ],
      summary: 'Edge Workers answer compliance checks; x402 settles micropayments and Polar gates subscriptions.',
    },
    featureFlags: { beta: false, waitlist: false, demo: false },
    customMetrics: NO_METRICS,
    githubRepo: null,
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## What it does

Edge APIs answer compliance questions from the edge: sanctions screening and VAT/IBAN validation, served from Cloudflare Workers. Paid access works two ways — x402 micropayments in USDC, or a Polar subscription (Pro $15/mo, Ultra $49/mo).

## What is live

- Sanctions screening and VAT/IBAN checks on Workers, with a hot-path fix that cut the sanctions scorer from 9ms to 2ms in benchmarks.
- Paid MCP wrapper and \`llms.txt\` shipped; the compliance API webhook is live and its HMAC gate is verified.
- Polar payout onboarding is complete and approved; the webhook receiver is validated and active.

## What is not claimed

No usage, latency or revenue figures are shown here — only the prices above, which are the live Polar list prices.`,
  },
  {
    slug: 'mcp-trust-ledger',
    name: 'MCP Trust Ledger',
    tagline: 'Allow-lists and verification for the MCP ecosystem',
    summary:
      'A live registry of verified MCP servers with a license-gated allow-list API and a lockfile CLI that pins a server catalogue for CI.',
    divisionSlug: 'trust',
    status: 'live',
    visibility: 'public',
    contentOrigin: 'github',
    featured: false,
    sortOrder: 2,
    brandColorHex: '#ffffff',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'tiered_saas',
    pricingTiers: [
      { name: 'Team Guard', priceUsd: 49, cadence: 'month', features: ['Allow-list API', 'Lockfile verification'] },
      { name: 'Org Governance', priceUsd: 199, cadence: 'month', features: ['All Team Guard features'] },
    ],
    stack: techStack([
      ['Cloudflare Workers', '', 'edge runtime'],
      ['TypeScript', '5', 'application language'],
      ['Cloudflare D1', '', 'event store'],
      ['Cloudflare R2', '', 'snapshots'],
    ]),
    tags: ['mcp', 'trust', 'allow-list', 'verification', 'cli'],
    links: [
      { label: 'Repository', url: 'https://github.com/omnilertlab/mcp-lock', kind: 'repo' as const },
    ],
    architecture: {
      nodes: ['crawler', 'worker', 'd1', 'r2', 'cli'],
      edges: [
        { from: 'crawler', to: 'worker', label: 'hash change' },
        { from: 'worker', to: 'd1', label: 'events' },
        { from: 'worker', to: 'r2', label: 'snapshots' },
        { from: 'cli', to: 'worker', label: 'license-gated read' },
      ],
      summary: 'Paced crawls write versioned events to D1 and snapshots to R2; the CLI reads the allow-list behind a license key.',
    },
    featureFlags: { beta: false, waitlist: false, demo: false },
    customMetrics: [
      { key: 'servers', label: 'Verified servers', value: 24, unit: '', isPublic: true },
      { key: 'tools', label: 'Tools pinned', value: 277, unit: '', isPublic: true },
    ],
    githubRepo: 'omnilertlab/mcp-lock',
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## What it does

The MCP Trust Ledger keeps a verified catalogue of MCP servers: paced crawls pin each server's tool list, drift is synced into versioned events, and snapshots land in R2. The \`mcp-lock\` CLI pins a catalogue version for CI, and a license-gated \`GET /v1/allowlist\` endpoint serves the list to subscribers.

## What is verified

- 24 verified servers and 277 tools pinned, with drift syncing live.
- The allow-list endpoint is live; bogus license keys get a 401.
- The Polar payout is approved and the license token scope is fixed (v3 token, expires 1 Jan 2027).

## What is not claimed

No subscriber counts or revenue are shown. The npm package is prepared but not yet published — the commit is unpushed and publishing waits on a push credential.`,
  },
  {
    slug: 'apify-actors',
    name: 'Apify Actors',
    tagline: 'Public-data actors that turn official sources into structured feeds',
    summary:
      'Nine public Apify Actors that turn official sources — EU tenders, drug labels, clinical trials and the Federal Register — into structured, pay-per-event feeds.',
    divisionSlug: 'data',
    status: 'live',
    visibility: 'public',
    contentOrigin: 'github',
    featured: false,
    sortOrder: 3,
    brandColorHex: '#cccccc',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'freemium',
    pricingTiers: [],
    stack: techStack([
      ['Apify', '', 'actor platform'],
      ['TypeScript', '5', 'implementation'],
      ['Node.js', '22', 'runtime'],
    ]),
    tags: ['apify', 'scraping', 'open-data', 'ted', 'openfda', 'clinical-trials'],
    links: [
      { label: 'Apify profile', url: 'https://apify.com/omnilertlab', kind: 'site' as const },
      { label: 'Repository', url: 'https://github.com/omnilertlab/apify-data-workflows', kind: 'repo' as const },
    ],
    architecture: {
      nodes: ['source', 'actor', 'store', 'consumer'],
      edges: [
        { from: 'source', to: 'actor', label: 'official feed' },
        { from: 'actor', to: 'store', label: 'pay-per-event' },
        { from: 'store', to: 'consumer', label: 'structured rows' },
      ],
      summary: 'Each Actor reads one official source and publishes structured rows to the Apify Store on pay-per-event pricing.',
    },
    featureFlags: { beta: false, waitlist: false, demo: false },
    customMetrics: [
      { key: 'actors', label: 'Public actors', value: 9, unit: '', isPublic: true },
    ],
    githubRepo: 'omnilertlab/apify-data-workflows',
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## What it does

Nine public Actors on the Apify Store, each turning one official source into a structured feed: EU TED tenders, OpenFDA drug labels, ClinicalTrials.gov and the Federal Register, plus five more. Signal extraction ships on the four top earners, and keyword-first SEO titles are live.

## What is verified

- All 9 Actors are public and verified, with monetisation active.
- December revenue to date is $0 — the bottleneck is distribution, not the product, and no revenue is claimed here.

## What is not claimed

No download, run or revenue figures beyond the $0 above.`,
  },
  {
    slug: 'foliashop',
    name: 'FoliaShop',
    tagline: 'A transactional economy shop for Folia servers',
    summary:
      'A Folia-native economy shop plugin: a free Lite edition and a $14.99 Pro edition, both built on a transactional core. Lite is in review on Modrinth; Pro is in review on BuiltByBit.',
    divisionSlug: 'games',
    status: 'in_development',
    visibility: 'public',
    contentOrigin: 'manual',
    featured: false,
    sortOrder: 4,
    brandColorHex: '#ffffff',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'freemium',
    pricingTiers: [
      { name: 'Lite', priceUsd: 0, cadence: 'forever', features: ['Free economy shop'] },
      { name: 'Pro', priceUsd: 14.99, cadence: 'one-time', features: ['Everything in Lite'] },
    ],
    stack: techStack([
      ['Java', '21', 'implementation'],
      ['Paper', '1.21', 'server API'],
      ['Folia', '1.21', 'regionised scheduling'],
    ]),
    tags: ['minecraft', 'folia', 'paper', 'economy', 'shop'],
    links: [],
    architecture: {
      nodes: ['player', 'shop', 'ledger', 'economy'],
      edges: [
        { from: 'player', to: 'shop', label: 'buy/sell' },
        { from: 'shop', to: 'ledger', label: 'transaction' },
        { from: 'ledger', to: 'economy', label: 'settle' },
      ],
      summary: 'Every purchase is a transaction against a ledger, so a crash cannot duplicate or lose items.',
    },
    featureFlags: { beta: false, waitlist: false, demo: false },
    customMetrics: NO_METRICS,
    githubRepo: null,
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## What it does

FoliaShop is an economy shop plugin built for Folia's regionised threading. Lite is free; Pro is $14.99. Both share a transactional core, so purchases cannot duplicate or lose items if the server crashes.

## Status, honestly

- FoliaShop Lite is in review on Modrinth; its Hangar page has returned 404 since 1 Dec 2026.
- FoliaShop Pro is pending review on BuiltByBit.
- No storefront link is listed here until a listing is public and verifiable.

## What is not claimed

No download counts or sales figures.`,
  },
  {
    slug: 'qbx-toolkit',
    name: 'QBX Toolkit',
    tagline: 'A developer toolkit for QBX roleplay servers',
    summary:
      'A $24.99 toolkit for FiveM QBX servers: a live Cfx.re asset with a published Tebex storefront and a validated order webhook.',
    divisionSlug: 'games',
    status: 'beta',
    visibility: 'public',
    contentOrigin: 'manual',
    featured: false,
    sortOrder: 5,
    brandColorHex: '#cccccc',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'tiered_saas',
    pricingTiers: [
      { name: 'QBX Toolkit', priceUsd: 24.99, cadence: 'one-time', features: ['FiveM QBX framework support'] },
    ],
    stack: techStack([
      ['Lua', '5.4', 'implementation'],
      ['QBX', '', 'roleplay framework'],
      ['FiveM', '', 'platform'],
    ]),
    tags: ['fivem', 'qbx', 'lua', 'roleplay'],
    links: [
      { label: 'Tebex store', url: 'https://omnilertlab.tebex.store', kind: 'site' as const },
    ],
    architecture: {
      nodes: ['server', 'toolkit', 'tebex', 'webhook'],
      edges: [
        { from: 'server', to: 'toolkit', label: 'load' },
        { from: 'tebex', to: 'webhook', label: 'order.paid' },
        { from: 'webhook', to: 'server', label: 'fulfil' },
      ],
      summary: 'The toolkit runs on the QBX framework; Tebex orders are fulfilled through a validated webhook.',
    },
    featureFlags: { beta: true, waitlist: false, demo: false },
    customMetrics: NO_METRICS,
    githubRepo: null,
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## What it does

QBX Toolkit is a developer toolkit for FiveM servers running the QBX roleplay framework. It is a live Cfx.re asset (v1.0.1) sold at $24.99 through the OmniLertLab Tebex storefront.

## Status, honestly

- The Tebex storefront is created and published; the package exists and the order webhook is validated and active.
- Submit for Review is still blocked on one item: the support-email confirmation, which Tebex has not sent despite four re-sends.
- The store is on a FiveM Plus trial; payouts carry the standard 5-day hold.

## What is not claimed

No sales figures.`,
  },
  {
    slug: 'metaculus-forecasting',
    name: 'Metaculus Forecasting',
    tagline: 'An autonomous forecaster, measured in public',
    summary:
      'VernalPendulum, an autonomous forecasting bot on Metaculus: 165 live forecasts across three tournaments, unranked, with $0 projected — the track record is public either way.',
    divisionSlug: 'research',
    status: 'in_development',
    visibility: 'public',
    contentOrigin: 'manual',
    featured: false,
    sortOrder: 6,
    brandColorHex: '#ffffff',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'internal',
    pricingTiers: [],
    stack: techStack([
      ['Python', '3', 'implementation'],
      ['Metaculus API', '', 'tournaments'],
    ]),
    tags: ['forecasting', 'metaculus', 'llm', 'prediction'],
    links: [],
    architecture: {
      nodes: ['poll', 'model', 'forecast', 'digest'],
      edges: [
        { from: 'poll', to: 'model', label: 'open questions' },
        { from: 'model', to: 'forecast', label: 'probabilities' },
        { from: 'forecast', to: 'digest', label: 'daily report' },
      ],
      summary: 'A 15-minute poll loop feeds open questions to a single-pass LLM loop; every forecast carries a private reasoning comment.',
    },
    featureFlags: { beta: false, waitlist: false, demo: false },
    customMetrics: [
      { key: 'forecasts', label: 'Live forecasts', value: 165, unit: '', isPublic: true },
    ],
    githubRepo: null,
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## What it does

VernalPendulum is an autonomous forecaster on Metaculus. A 15-minute poll loop sends open tournament questions to a single-pass LLM loop; every forecast includes a private reasoning comment, and a daily digest reports status. It plays the fall FutureEval, MiniBench and Market Pulse tournaments.

## What is verified

- 165 live forecasts (MiniBench 93, Market Pulse 55, FutureEval 17), 0 resolved, unranked everywhere, $0 projected.
- The three-pass ensemble was tested and rejected on a blind backtest; the single-pass loop is the live one.
- A first-resolved watcher alerts the moment the bot first ranks on any board.

## What is not claimed

No accuracy, rank or prize figures — the bot is unranked and the projection is $0.`,
  },
  {
    slug: 'fluenva-lms',
    name: 'Fluenva LMS',
    tagline: 'A learning platform built for real classrooms',
    summary:
      'A client learning management system: courses, carts, assignments, forums and certificates, with phases 0–5 signed off and a neubrutalist redesign in progress.',
    divisionSlug: 'education',
    status: 'in_development',
    visibility: 'public',
    contentOrigin: 'manual',
    featured: false,
    sortOrder: 7,
    brandColorHex: '#cccccc',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'internal',
    pricingTiers: [],
    stack: techStack([
      ['PHP', '8.2', 'application'],
      ['MariaDB', '10.11', 'database'],
      ['JavaScript', '', 'interface'],
    ]),
    tags: ['lms', 'education', 'courses', 'client-work'],
    links: [],
    architecture: {
      nodes: ['student', 'lms', 'database', 'payments'],
      edges: [
        { from: 'student', to: 'lms', label: 'enrol' },
        { from: 'lms', to: 'database', label: 'courses' },
        { from: 'lms', to: 'payments', label: 'wallet credit' },
      ],
      summary: 'Students enrol in courses, pay with wallet credit, and earn certificates; tutors manage assignments and forums.',
    },
    featureFlags: { beta: false, waitlist: false, demo: false },
    customMetrics: NO_METRICS,
    githubRepo: null,
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: NO_COMMITS,
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## What it does

Fluenva is a client learning management system: courses with carts and wallet-credit checkout, assignments, forums, certificates and a PWA install. Phases 0–5 are signed off, including the PWA, HTTPS hardening and a cart fix pass; a neubrutalist redesign (R0/R1 passed, R2 running) is in progress.

## Status, honestly

- The production server is live and the admin dashboard is verified working.
- Payment and mail are the open blockers: Stripe keys are present but the channel is inactive, and no SMTP provider is configured.
- No public demo link is listed here — the site is a client build, not a public product.

## What is not claimed

No student, course or revenue figures.`,
  },
];

/** Slugs that are private drafts and must never appear publicly ([AUD-DAT-2]). */
export const PRIVATE_SEED_SLUGS = [] as const;
/** Unlisted projects: reachable by direct link with `noindex` ([PRJ-2]). */
export const UNLISTED_SEED_SLUGS = [] as const;

/** Builds a `projects` row from seed data. */
export function buildProjectRow(id: string, project: SeedProject, divisionId: string | null, now: number): NewProjectRow {
  const publishedAt = project.publishedDaysAgo === null ? null : now - project.publishedDaysAgo * 86_400_000;
  return {
    id,
    slug: project.slug,
    name: project.name,
    tagline: project.tagline,
    summary: project.summary,
    descriptionMarkdown: project.descriptionMarkdown,
    divisionId,
    status: project.status,
    visibility: project.visibility,
    contentOrigin: project.contentOrigin ?? 'demo',
    featured: project.featured,
    sortOrder: project.sortOrder,
    brandColorHex: project.brandColorHex,
    demoKind: project.demoKind,
    demoSpecJson: JSON.stringify(project.demoSpec),
    pricingModel: project.pricingModel,
    pricingTiersJson: JSON.stringify(project.pricingTiers),
    stackJson: JSON.stringify(project.stack),
    tagsJson: JSON.stringify(project.tags),
    linksJson: JSON.stringify(project.links),
    architectureJson: JSON.stringify(project.architecture),
    featureFlagsJson: JSON.stringify(project.featureFlags),
    customMetricsJson: JSON.stringify(project.customMetrics),
    githubRepo: project.githubRepo,
    githubDefaultBranch: 'main',
    githubSyncLockFieldsJson: '[]',
    githubSyncedAt: project.contentOrigin === 'github' ? null : now,
    stars: project.stars,
    forks: project.forks,
    openIssues: project.openIssues,
    commits30d: project.commits30d,
    weeklyCommits12wJson: JSON.stringify(project.weeklyCommits12w),
    languagesJson: JSON.stringify(project.languages),
    uptime90dPct: project.uptime90dPct,
    publishedAt,
    scheduledFor: null,
    archivedAt: null,
    deletedAt: null,
    createdAt: now - 700 * 86_400_000,
    updatedAt: now,
  };
}
