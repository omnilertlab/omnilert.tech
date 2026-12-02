/**
 * Seeded documentation pages ([PRJ-7]): 25 published pages across the nine
 * seeded projects, three per project, with version tags and token estimates.
 */
import type { NewProjectDocRow } from '@/lib/db/schema';
import { estimateTokens, tokenEstimate } from '@/lib/math';
import { SEED_PROJECTS } from '@/lib/seed/sample-projects';

export interface SeedDoc {
  readonly projectSlug: string;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly section: 'guide' | 'reference' | 'concept' | 'operations';
  readonly versionTag: string;
  readonly sortOrder: number;
  readonly bodyMarkdown: string;
}

const SECTION_TITLES = ['Overview', 'Setup', 'Usage', 'Operations'] as const;

/** Renders a doc body with stable section headings. */
function body(title: string, paragraphs: readonly string[]): string {
  const sections = paragraphs
    .map((text, index) => '## ' + (SECTION_TITLES[index % SECTION_TITLES.length] ?? 'Details') + '\n\n' + text)
    .join('\n\n');
  return '# ' + title + '\n\n' + sections + '\n';
}

export const SEED_DOCS: readonly SeedDoc[] = [
  {
    projectSlug: 'aether-queue',
    slug: 'quickstart',
    title: 'Quickstart',
    summary: 'Install Aether Queue, enqueue the first job and drain it in under five minutes.',
    section: 'guide',
    versionTag: '1.4.0',
    sortOrder: 1,
    bodyMarkdown: body('Quickstart', [
      'Install the package, point it at a SQLite file and start a worker. No external broker is required.',
      'Run the init command to create the queue tables, then pass the same database URL to producers and workers.',
      'Enqueue a job with the client; the call resolves once the job is durably appended to the log.',
    ]),
  },
  {
    projectSlug: 'aether-queue',
    slug: 'delivery-guarantees',
    title: 'Delivery guarantees',
    summary: 'How leases, retries and the dead-letter queue combine into at-least-once delivery.',
    section: 'concept',
    versionTag: '1.4.0',
    sortOrder: 2,
    bodyMarkdown: body('Delivery guarantees', [
      'Jobs are appended to an immutable log and leased to workers for a bounded duration.',
      'A lease that expires without an acknowledgement returns the job to the scheduler with an incremented attempt count.',
      'After the final attempt the job moves to the dead-letter queue; replaying it is an explicit, audited operation.',
    ]),
  },
  {
    projectSlug: 'aether-queue',
    slug: 'operations',
    title: 'Operating the queue',
    summary: 'Metrics, retention and safe compaction for long-running deployments.',
    section: 'operations',
    versionTag: '1.4.0',
    sortOrder: 3,
    bodyMarkdown: body('Operating the queue', [
      'Expose queued-job and dispatch-latency gauges to your metrics pipeline; both are cheap to collect.',
      'Completed jobs are pruned on a configurable retention window that defaults to seven days.',
      'Compaction rewrites the log while holding a write lease; it never deletes undelivered jobs.',
    ]),
  },
  {
    projectSlug: 'chronicle-db',
    slug: 'getting-started',
    title: 'Getting started',
    summary: 'Open a Chronicle database, write events and query a historical commit.',
    section: 'guide',
    versionTag: '0.9.2',
    sortOrder: 1,
    bodyMarkdown: body('Getting started', [
      'Chronicle ships as a native binding plus a TypeScript client; opening a path returns a database handle.',
      'Writes append immutable pages, and each commit records the page index needed to reconstruct that snapshot.',
      'Pass a commit id to the query function to read the database as of any historical point.',
    ]),
  },
  {
    projectSlug: 'chronicle-db',
    slug: 'page-format',
    title: 'Page format reference',
    summary: 'Byte layout, compression window and checksum rules for immutable pages.',
    section: 'reference',
    versionTag: '0.9.2',
    sortOrder: 2,
    bodyMarkdown: body('Page format reference', [
      'Each page begins with a header carrying a magic value, a version, the uncompressed length and a CRC32C.',
      'Payloads are compressed with a 128 KiB window; the compactor rewrites only pages outside the retention window.',
      'Readers verify the checksum before decoding and surface a structured error rather than panicking.',
    ]),
  },
  {
    projectSlug: 'chronicle-db',
    slug: 'branching-model',
    title: 'Branching model',
    summary: 'How branches, snapshots and compaction interact over time.',
    section: 'concept',
    versionTag: '0.9.2',
    sortOrder: 3,
    bodyMarkdown: body('Branching model', [
      'A branch is a pointer to a commit plus a set of pinned pages that compaction must not reclaim.',
      'Merging compares page indexes and copies only divergent pages, so branches stay cheap.',
      'Deleting a branch releases its pins; reclaimed pages are zeroed during the next compaction pass.',
    ]),
  },
  {
    projectSlug: 'specter-eval',
    slug: 'writing-scorers',
    title: 'Writing scorers',
    summary: 'Implement a deterministic scorer and register it with the evaluation runner.',
    section: 'guide',
    versionTag: '0.6.0',
    sortOrder: 1,
    bodyMarkdown: body('Writing scorers', [
      'A scorer is a pure function that receives the case, the model output and a rubric, and returns a score between 0 and 1.',
      'Scorers must not perform I/O; anything network-bound belongs in the dataset preparation step.',
      'Register scorers by name so the CI gate can compare historical runs case by case.',
    ]),
  },
  {
    projectSlug: 'specter-eval',
    slug: 'budget-guard',
    title: 'Budget guard',
    summary: 'Daily and monthly spend ceilings that abort runs instead of overspending.',
    section: 'operations',
    versionTag: '0.6.0',
    sortOrder: 2,
    bodyMarkdown: body('Budget guard', [
      'Each run records prompt and completion tokens plus an estimated cost in US dollars.',
      'Before a provider call the runner checks the configured daily and monthly ceilings.',
      'A breach aborts the run with a structured error; partial results stay in the results store for inspection.',
    ]),
  },
  {
    projectSlug: 'specter-eval',
    slug: 'ci-gate',
    title: 'CI gate reference',
    summary: 'Threshold, regression tolerance and exit codes for the verify command.',
    section: 'reference',
    versionTag: '0.6.0',
    sortOrder: 3,
    bodyMarkdown: body('CI gate reference', [
      'The verify command compares the current run against the last accepted baseline.',
      'Exit code 0 means every scorer stayed above its threshold, 1 means a regression, 2 means infrastructure failure.',
      'The tolerance flag allows small score drift caused by sampling while still failing on real regressions.',
    ]),
  },
  {
    projectSlug: 'lattice-ui',
    slug: 'installation',
    title: 'Installation',
    summary: 'Add Lattice UI to a Next.js or Vite application with token-only styling.',
    section: 'guide',
    versionTag: '2.3.0',
    sortOrder: 1,
    bodyMarkdown: body('Installation', [
      'Install the package and import the token stylesheet once in your root layout.',
      'Tokens are CSS custom properties on the root and theme selectors; components never inline colours.',
      'Wrap the tree in the provider component to enable keyboard shortcuts and density modes.',
    ]),
  },
  {
    projectSlug: 'lattice-ui',
    slug: 'token-reference',
    title: 'Token reference',
    summary: 'Spacing, type, radius and colour tokens with their semantic roles.',
    section: 'reference',
    versionTag: '2.3.0',
    sortOrder: 2,
    bodyMarkdown: body('Token reference', [
      'Spacing tokens sit on a 4px baseline grid and step from one to sixteen.',
      'Type tokens pair a size with a line height and a tracking value so headings stay optically consistent.',
      'Colour tokens encode role rather than hue: surface, muted text, accent and danger.',
    ]),
  },
  {
    projectSlug: 'lattice-ui',
    slug: 'accessibility',
    title: 'Accessibility contract',
    summary: 'Keyboard, focus, contrast and motion guarantees every component must satisfy.',
    section: 'concept',
    versionTag: '2.3.0',
    sortOrder: 3,
    bodyMarkdown: body('Accessibility contract', [
      'Every interactive component is operable with a keyboard alone and exposes a visible focus ring.',
      'Contrast meets WCAG 2.2 AA in both themes, and the token set is contrast-tested in CI.',
      'Motion respects the reduced-motion preference and never blocks content from rendering.',
    ]),
  },
  {
    projectSlug: 'wireframe-mcp',
    slug: 'installation',
    title: 'Installation',
    summary: 'Run Wireframe MCP locally over stdio and connect it to an agent.',
    section: 'guide',
    versionTag: '0.5.0',
    sortOrder: 1,
    bodyMarkdown: body('Installation', [
      'Install the package and add a single entry to your MCP client configuration.',
      'The server speaks JSON-RPC over stdio; no ports, no credentials and no network access are required.',
      'Every tool is declared with a Zod schema, so clients discover the expected arguments automatically.',
    ]),
  },
  {
    projectSlug: 'wireframe-mcp',
    slug: 'tools',
    title: 'Tool reference',
    summary: 'Layout, palette and lint tools with their argument schemas.',
    section: 'reference',
    versionTag: '0.5.0',
    sortOrder: 2,
    bodyMarkdown: body('Tool reference', [
      'The layout tool composes a 12-column grid from semantic regions and returns the resolved spacing.',
      'The palette tool maps semantic roles to the studio token set instead of raw colours.',
      'The lint tool reports violations of the 4px baseline, contrast targets and touch targets.',
    ]),
  },
  {
    projectSlug: 'wireframe-mcp',
    slug: 'transport',
    title: 'Transport and hosting',
    summary: 'Choosing between local stdio and the hosted streamable transport.',
    section: 'operations',
    versionTag: '0.5.0',
    sortOrder: 3,
    bodyMarkdown: body('Transport and hosting', [
      'Local stdio keeps everything on the developer machine and needs no credentials.',
      'The hosted transport adds shared palettes, an audit log and per-token rate limits.',
      'Both transports expose the same tool surface; only authentication and logging differ.',
    ]),
  },
  {
    projectSlug: 'vaulthouse',
    slug: 'envelope-encryption',
    title: 'Envelope encryption',
    summary: 'Ciphertext layout, key ids and rotation semantics for encrypted fields.',
    section: 'concept',
    versionTag: '1.2.0',
    sortOrder: 1,
    bodyMarkdown: body('Envelope encryption', [
      'Every ciphertext carries a version, a key id, an initialisation vector, an authentication tag and the payload.',
      'The key id travels with the value so rotation never requires a schema migration.',
      'Decryption verifies the authentication tag before returning plaintext; tampering is a hard error.',
    ]),
  },
  {
    projectSlug: 'vaulthouse',
    slug: 'blind-indexes',
    title: 'Blind indexes',
    summary: 'Lookups over encrypted columns without revealing plaintext.',
    section: 'reference',
    versionTag: '1.2.0',
    sortOrder: 2,
    bodyMarkdown: body('Blind indexes', [
      'A blind index is HMAC-SHA256 of the normalised plaintext under a dedicated index key.',
      'Indexes are stored next to the ciphertext and used for equality lookups only.',
      'Rotating the index key requires a background re-index; the SDK reports progress per table.',
    ]),
  },
  {
    projectSlug: 'vaulthouse',
    slug: 'key-rotation',
    title: 'Key rotation runbook',
    summary: 'Step-by-step rotation with zero downtime.',
    section: 'operations',
    versionTag: '1.2.0',
    sortOrder: 3,
    bodyMarkdown: body('Key rotation runbook', [
      'Publish the new key with a fresh id and keep the previous key available for reads.',
      'Switch writes to the new key, then backfill old rows with a bounded batch job.',
      'Retire the previous key once zero rows reference it; the audit log records every step.',
    ]),
  },
  {
    projectSlug: 'edge-pulse',
    slug: 'installation',
    title: 'Installation',
    summary: 'Deploy Edge Pulse next to your app and start collecting daily rollups.',
    section: 'guide',
    versionTag: '0.4.0',
    sortOrder: 1,
    bodyMarkdown: body('Installation', [
      'Deploy the collector as a single process backed by a SQLite file or LibSQL database.',
      'Add the tracking snippet once; it sends no cookies and no identifiers.',
      'Rollups are written once per day and the dashboard reads only aggregate rows.',
    ]),
  },
  {
    projectSlug: 'edge-pulse',
    slug: 'privacy-model',
    title: 'Privacy model',
    summary: 'What is stored, what is discarded and how salt rotation works.',
    section: 'concept',
    versionTag: '0.4.0',
    sortOrder: 2,
    bodyMarkdown: body('Privacy model', [
      'Raw IP addresses are hashed with a daily rotating salt and used only to deduplicate a single day.',
      'Only daily aggregates reach durable storage; event-level rows are discarded after the rollup.',
      'Retention is configurable and defaults to 180 days with automatic deletion.',
    ]),
  },
  {
    projectSlug: 'edge-pulse',
    slug: 'rollup-api',
    title: 'Rollup API',
    summary: 'Query daily aggregates and export them as CSV or JSON.',
    section: 'reference',
    versionTag: '0.4.0',
    sortOrder: 3,
    bodyMarkdown: body('Rollup API', [
      'The rollup endpoint returns daily rows with pageviews, unique visitors and CTA clicks for a path and date range.',
      'CSV exports guard against formula injection by prefixing dangerous leading characters.',
      'All responses include an entity tag so dashboards can revalidate cheaply.',
    ]),
  },
  {
    projectSlug: 'foundry-blueprint',
    slug: 'getting-started',
    title: 'Getting started',
    summary: 'Author a design contract and compile it into tokens and rules.',
    section: 'guide',
    versionTag: '2.0.0',
    sortOrder: 1,
    bodyMarkdown: body('Getting started', [
      'A contract is one JSON document: spacing baseline, type scale, colour roles and contrast target.',
      'Compile it to CSS custom properties, a Tailwind preset and an agent-readable summary in one command.',
      'The compiled output is deterministic, so CI can diff it and fail on accidental drift.',
    ]),
  },
  {
    projectSlug: 'foundry-blueprint',
    slug: 'contract-schema',
    title: 'Contract schema',
    summary: 'Every contract field, its bounds and its defaults.',
    section: 'reference',
    versionTag: '2.0.0',
    sortOrder: 2,
    bodyMarkdown: body('Contract schema', [
      'Spacing accepts a baseline between 2 and 8 pixels; every other spacing value is derived from it.',
      'Colour roles are semantic: surface, muted, accent, danger. Hue never appears in a contract.',
      'Contrast targets are AA or AAA and are verified for every colour pair in both themes.',
    ]),
  },
  {
    projectSlug: 'foundry-blueprint',
    slug: 'ci-enforcement',
    title: 'CI enforcement',
    summary: 'Wiring the contract check into a pipeline without slowing it down.',
    section: 'operations',
    versionTag: '2.0.0',
    sortOrder: 3,
    bodyMarkdown: body('CI enforcement', [
      'The check runs in under a second on the compiled output, so it can sit in the pre-commit hook.',
      'Violations report the file, the token and the expected value; there are no warnings without a rule.',
      'Contracts are versioned with the repository, so a design change is a reviewable diff.',
    ]),
  },
  {
    projectSlug: 'omnilert-lab',
    slug: 'local-development',
    title: 'Local development',
    summary: 'Clone the repository, run the zero-configuration development server and open the seeded studio.',
    section: 'operations',
    versionTag: '1.0.0',
    sortOrder: 1,
    bodyMarkdown: body('Local development', [
      'Requires Node.js 20.11 or newer and pnpm. Run pnpm install --frozen-lockfile, then pnpm dev and open http://localhost:3000.',
      'No environment variables are needed: the app creates .data/foundry.db, runs the checked-in migrations and seeds the studio profile on first read.',
      'Run pnpm verify:fast before opening a pull request; it typechecks, lints, runs the unit and integration suites, and checks the requirement registry.',
    ]),
  },
];

/** Builds the project_docs rows for a seed run (published, with token estimates). */
export function buildDocRows(projectIdBySlug: ReadonlyMap<string, string>, now: number): NewProjectDocRow[] {
  const rows: NewProjectDocRow[] = [];
  SEED_DOCS.forEach((doc, index) => {
    const projectId = projectIdBySlug.get(doc.projectSlug);
    if (!projectId) return;
    rows.push({
      id: 'doc_' + String(index + 1).padStart(3, '0') + '_' + doc.slug,
      projectId,
      slug: doc.slug,
      title: doc.title,
      summary: doc.summary,
      bodyMarkdown: doc.bodyMarkdown,
      section: doc.section,
      versionTag: doc.versionTag,
      isPublished: true,
      sortOrder: doc.sortOrder,
      tokenEstimate: tokenEstimate(doc.bodyMarkdown),
      createdAt: now - 120 * 86_400_000,
      updatedAt: now,
    });
  });
  return rows;
}

/** Number of seeded documentation pages. */
export function seededDocCount(): number {
  return SEED_DOCS.length;
}

/** Seed integrity guard: every doc must point at a seeded project. */
export function assertDocsMatchProjects(): void {
  const slugs = new Set(SEED_PROJECTS.map((project) => project.slug));
  for (const doc of SEED_DOCS) {
    if (!slugs.has(doc.projectSlug)) throw new Error('seed doc references unknown project: ' + doc.projectSlug);
  }
}

/** Sum of every seeded doc token estimate (used by the agent Markdown budget). */
export function seededDocTokenTotal(): number {
  return SEED_DOCS.reduce((total, doc) => total + estimateTokens(doc.bodyMarkdown), 0);
}
