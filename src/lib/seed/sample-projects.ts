/**
 * Seeded 8-project portfolio ([PRJ-16]).
 *
 * Seven public projects, one unlisted (accessible by URL only) and one private
 * draft that must never appear in public aggregates ([AUD-DAT-2]). Metric
 * values are deterministic so health scores, percentiles and velocity deltas
 * are reproducible across seeds, tests and independent re-derivation.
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

export const SEED_PROJECTS: readonly SeedProject[] = [
  {
    slug: 'aether-queue',
    name: 'Aether Queue',
    tagline: 'Durable job queues with exactly-once delivery guarantees',
    summary:
      'A single-binary durable queue for TypeScript services: at-least-once delivery, idempotent consumers and a deterministic replay log.',
    divisionSlug: 'infrastructure',
    status: 'live',
    visibility: 'unlisted',
    featured: true,
    sortOrder: 1,
    brandColorHex: '#2563eb',
    demoKind: 'terminal',
    demoSpec: {
      kind: 'terminal',
      title: 'Enqueue and drain a batch',
      prompt: '$ npx aether enqueue --queue emails --payload ./batch.json',
      lines: [
        { text: 'aether 1.4.0 · sqlite-backed · 1 writer, 4 workers', tone: 'muted' },
        { text: '✓ queued 1,024 jobs in 41ms', tone: 'success' },
        { text: '✓ drained 1,024 jobs in 2.8s (365 jobs/s)', tone: 'success' },
        { text: 'retries=0 duplicates=0', tone: 'muted' },
      ],
    } as Record<string, unknown>,
    pricingModel: 'free_oss',
    pricingTiers: [{ name: 'Open source', priceUsd: 0, cadence: 'forever', features: ['MIT licensed', 'Unlimited jobs', 'Community support'] }],
    stack: techStack([
      ['TypeScript', '5.9', 'implementation'],
      ['SQLite', '3.47', 'durable log'],
      ['Node.js', '22 LTS', 'runtime'],
    ]),
    tags: ['queue', 'durability', 'background-jobs'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/aether-queue', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/aether-queue/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['producer', 'log', 'scheduler', 'worker', 'dead-letter'],
      edges: [
        { from: 'producer', to: 'log', label: 'append' },
        { from: 'log', to: 'scheduler', label: 'lease' },
        { from: 'scheduler', to: 'worker', label: 'dispatch' },
        { from: 'worker', to: 'dead-letter', label: 'exhausted retries' },
      ],
      summary: 'Append-only log with leased dispatch and an explicit dead-letter path.',
    },
    featureFlags: { beta: false, waitlist: false, demo: true },
    customMetrics: [
      { key: 'throughput', label: 'Jobs/s', value: 365, unit: 'jobs/s', isPublic: true },
      { key: 'p99', label: 'p99 latency', value: 42, unit: 'ms', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/aether-queue',
    stars: 4820,
    forks: 312,
    openIssues: 18,
    commits30d: 96,
    weeklyCommits12w: [14, 18, 21, 19, 24, 22, 26, 31, 28, 34, 37, 41],
    languages: { TypeScript: 812_000, Rust: 96_000, Shell: 12_000 },
    uptime90dPct: 99.98,
    publishedDaysAgo: 420,
    descriptionMarkdown:
      'Aether Queue keeps ordering guarantees explicit. Producers append to a durable log, the scheduler leases batches to workers, and exhausted retries land in a dead-letter queue you can replay byte-for-byte.',
  },
  {
    slug: 'chronicle-db',
    name: 'Chronicle DB',
    tagline: 'An append-only embedded database with time-travel queries',
    summary:
      'Embedded storage engine with branchable history: query any commit, diff two snapshots, and export a consistent slice for analytics.',
    divisionSlug: 'infrastructure',
    status: 'live',
    visibility: 'public',
    featured: true,
    sortOrder: 2,
    brandColorHex: '#0f766e',
    demoKind: 'api',
    demoSpec: {
      kind: 'api',
      title: 'Time-travel query',
      endpoints: [
        { method: 'GET', path: '/v1/branches', description: 'List branches', response: { branches: ['main', 'experiment/compaction'] } },
        {
          method: 'GET',
          path: '/v1/query?commit=7f3a&sql=select%20count(*)%20from%20events',
          description: 'Query a historical commit',
          response: { commit: '7f3a', rows: [{ count: 48210 }], elapsedMs: 3 },
        },
      ],
    } as Record<string, unknown>,
    pricingModel: 'freemium',
    pricingTiers: [
      { name: 'Hobby', priceUsd: 0, cadence: 'month', features: ['1 branch', 'Local only'] },
      { name: 'Team', priceUsd: 24, cadence: 'month', features: ['Unlimited branches', 'Encrypted replicas'] },
    ],
    stack: techStack([
      ['Rust', '1.83', 'storage engine'],
      ['TypeScript', '5.9', 'client bindings'],
      ['SQLite', '3.47', 'index layer'],
    ]),
    tags: ['database', 'time-travel', 'embedded'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/chronicle-db', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/chronicle-db/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['client', 'query-planner', 'immutable-pages', 'compactor'],
      edges: [
        { from: 'client', to: 'query-planner', label: 'SQL' },
        { from: 'query-planner', to: 'immutable-pages', label: 'scan' },
        { from: 'compactor', to: 'immutable-pages', label: 'rewrite' },
      ],
      summary: 'Immutable pages plus a planner that resolves any commit through a page index.',
    },
    featureFlags: { beta: false, waitlist: false, demo: true },
    customMetrics: [
      { key: 'p50', label: 'Query p50', value: 3, unit: 'ms', isPublic: true },
      { key: 'compression', label: 'Compression', value: 4.2, unit: '×', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/chronicle-db',
    stars: 3140,
    forks: 208,
    openIssues: 26,
    commits30d: 58,
    weeklyCommits12w: [8, 9, 11, 12, 10, 14, 15, 13, 16, 18, 17, 21],
    languages: { Rust: 640_000, TypeScript: 128_000 },
    uptime90dPct: 99.95,
    publishedDaysAgo: 330,
    descriptionMarkdown:
      'Chronicle DB writes immutable pages and keeps a page index per commit, so time travel is a planner problem rather than a backup problem.',
  },
  {
    slug: 'specter-eval',
    name: 'Specter Eval',
    tagline: 'Regression testing for LLM prompts with golden datasets',
    summary:
      'Snapshot, diff and gate model outputs in CI: deterministic scorers, budget guards and a diff view built for prompt review.',
    divisionSlug: 'applied-ai',
    status: 'beta',
    visibility: 'public',
    featured: true,
    sortOrder: 3,
    brandColorHex: '#7c3aed',
    demoKind: 'config',
    demoSpec: {
      kind: 'config',
      title: 'Configure a scorer',
      controls: [
        { key: 'scorer', label: 'Scorer', type: 'select', options: ['exact', 'semantic', 'rubric'], defaultValue: 'rubric' },
        { key: 'threshold', label: 'Pass threshold', type: 'range', min: 0, max: 1, defaultValue: 0.86 },
        { key: 'dataset', label: 'Dataset', type: 'text', defaultValue: 'support-triage' },
      ],
      template: 'scorer={{scorer}} threshold={{threshold}} dataset={{dataset}}',
    } as Record<string, unknown>,
    pricingModel: 'tiered_saas',
    pricingTiers: [
      { name: 'Solo', priceUsd: 0, cadence: 'month', features: ['500 eval runs/mo'] },
      { name: 'Studio', priceUsd: 89, cadence: 'month', features: ['25k eval runs/mo', 'Rubric scorers'] },
      { name: 'Enterprise', priceUsd: null, cadence: 'year', features: ['SSO', 'Private runners'] },
    ],
    stack: techStack([
      ['TypeScript', '5.9', 'implementation'],
      ['Postgres', '16', 'run history'],
      ['Next.js', '15', 'review UI'],
    ]),
    tags: ['llm', 'evaluation', 'ci'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/specter-eval', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/specter-eval/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['cli', 'runner', 'scorers', 'results-store', 'ci-gate'],
      edges: [
        { from: 'cli', to: 'runner', label: 'submit' },
        { from: 'runner', to: 'scorers', label: 'score' },
        { from: 'runner', to: 'results-store', label: 'persist' },
        { from: 'results-store', to: 'ci-gate', label: 'compare' },
      ],
      summary: 'Runs are scored by pluggable scorers and diffed against the last green baseline.',
    },
    featureFlags: { beta: true, waitlist: false, demo: true },
    customMetrics: [
      { key: 'runs', label: 'Runs evaluated', value: 184_000, unit: 'runs', isPublic: true },
      { key: 'flaky', label: 'Flaky rate', value: 0.6, unit: '%', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/specter-eval',
    stars: 1870,
    forks: 142,
    openIssues: 34,
    commits30d: 74,
    weeklyCommits12w: [12, 15, 14, 18, 21, 19, 23, 22, 26, 29, 31, 28],
    languages: { TypeScript: 420_000, Python: 86_000 },
    uptime90dPct: 99.72,
    publishedDaysAgo: 210,
    descriptionMarkdown:
      'Specter Eval treats prompts like code: every change runs against a golden dataset, scores are stored, and the CI gate compares against the last accepted baseline.',
  },
  {
    slug: 'lattice-ui',
    name: 'Lattice UI',
    tagline: 'A Swiss-grid React component system with token-only styling',
    summary:
      'Accessible primitives on a 4px baseline grid: every colour, radius and type step resolves from a token, and every component ships a keyboard path.',
    divisionSlug: 'product',
    status: 'live',
    visibility: 'public',
    featured: false,
    sortOrder: 4,
    brandColorHex: '#0d9488',
    demoKind: 'config',
    demoSpec: {
      kind: 'config',
      title: 'Token playground',
      controls: [
        { key: 'density', label: 'Density', type: 'select', options: ['compact', 'comfortable'], defaultValue: 'comfortable' },
        { key: 'radius', label: 'Radius', type: 'select', options: ['sm', 'md', 'lg'], defaultValue: 'md' },
      ],
      template: 'data-density="{{density}}" data-radius="{{radius}}"',
    } as Record<string, unknown>,
    pricingModel: 'free_oss',
    pricingTiers: [{ name: 'Open source', priceUsd: 0, cadence: 'forever', features: ['MIT licensed', 'Figma library', 'WCAG 2.2 AA'] }],
    stack: techStack([
      ['React', '19', 'runtime'],
      ['Tailwind CSS', '3.4', 'tokens'],
      ['TypeScript', '5.9', 'types'],
    ]),
    tags: ['design-system', 'react', 'accessibility'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/lattice-ui', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/lattice-ui/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['tokens', 'primitives', 'patterns', 'docs-site'],
      edges: [
        { from: 'tokens', to: 'primitives', label: 'resolve' },
        { from: 'primitives', to: 'patterns', label: 'compose' },
        { from: 'patterns', to: 'docs-site', label: 'document' },
      ],
      summary: 'Tokens feed primitives, primitives compose into patterns, patterns are documented with live props.',
    },
    featureFlags: { beta: false, waitlist: false, demo: true },
    customMetrics: [
      { key: 'components', label: 'Components', value: 48, unit: 'components', isPublic: true },
      { key: 'a11y', label: 'axe violations', value: 0, unit: 'issues', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/lattice-ui',
    stars: 2410,
    forks: 168,
    openIssues: 12,
    commits30d: 41,
    weeklyCommits12w: [6, 7, 9, 8, 11, 10, 12, 13, 12, 14, 15, 16],
    languages: { TypeScript: 268_000, CSS: 41_000 },
    uptime90dPct: 100,
    publishedDaysAgo: 540,
    descriptionMarkdown:
      'Lattice UI is the interface foundation this studio uses. Duplicated tokens are a build failure, not a code review comment.',
  },
  {
    slug: 'wireframe-mcp',
    name: 'Wireframe MCP',
    tagline: 'Model Context Protocol tools for sketching interfaces',
    summary:
      'An MCP server that gives agents wireframe primitives, a token palette and a layout linter, so generated interfaces stay on-grid and on-brand.',
    divisionSlug: 'applied-ai',
    status: 'beta',
    visibility: 'public',
    featured: false,
    sortOrder: 5,
    brandColorHex: '#0f766e',
    demoKind: 'api',
    demoSpec: {
      kind: 'api',
      title: 'Ask the server for a layout',
      endpoints: [
        {
          method: 'POST',
          path: '/mcp/tools/wireframe.layout',
          description: 'Compose a grid from semantic regions',
          response: { grid: '12 cols', regions: ['header', 'main', 'aside'], violations: [] },
        },
        {
          method: 'POST',
          path: '/mcp/tools/wireframe.lint',
          description: 'Check spacing against the 4px baseline',
          response: { ok: true, violations: [], repaired: 3 },
        },
      ],
    } as Record<string, unknown>,
    pricingModel: 'freemium',
    pricingTiers: [
      { name: 'Local', priceUsd: 0, cadence: 'forever', features: ['stdio transport', 'All tools', 'MIT licensed'] },
      { name: 'Team', priceUsd: 29, cadence: 'month', features: ['Hosted transport', 'Shared token palettes', 'Audit log'] },
    ],
    stack: techStack([
      ['TypeScript', '5.9', 'server'],
      ['Node.js', '22 LTS', 'runtime'],
      ['Zod', '3.25', 'tool schemas'],
    ]),
    tags: ['mcp', 'agents', 'design-tools'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/wireframe-mcp', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/wireframe-mcp/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['client', 'transport', 'tool-registry', 'layout-engine', 'linter'],
      edges: [
        { from: 'client', to: 'transport', label: 'JSON-RPC' },
        { from: 'transport', to: 'tool-registry', label: 'dispatch' },
        { from: 'tool-registry', to: 'layout-engine', label: 'compose' },
        { from: 'layout-engine', to: 'linter', label: 'validate' },
      ],
      summary: 'Tools are declared with Zod schemas, composed by the layout engine and checked by the baseline linter before a response is returned.',
    },
    featureFlags: { beta: true, waitlist: false, demo: true },
    customMetrics: [
      { key: 'tools', label: 'Registered tools', value: 14, unit: 'tools', isPublic: true },
      { key: 'p95', label: 'Tool p95', value: 41, unit: 'ms', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/wireframe-mcp',
    stars: 640,
    forks: 58,
    openIssues: 14,
    commits30d: 74,
    weeklyCommits12w: [8, 9, 11, 10, 13, 15, 14, 17, 19, 18, 21, 24],
    languages: { TypeScript: 118_000, JSON: 6_000 },
    uptime90dPct: 99.93,
    publishedDaysAgo: 118,
    descriptionMarkdown:
      'Wireframe MCP exists so an agent can propose a layout and be told, in the same turn, exactly which spacing rule it broke.',
  },
  {
    slug: 'vaulthouse',
    name: 'Vaulthouse',
    tagline: 'Field-level encryption for Postgres with envelope rotation',
    summary:
      'Envelope encryption with AES-256-GCM, blind indexes for lookups, and key rotation that never rewrites application code.',
    divisionSlug: 'infrastructure',
    status: 'maintenance',
    visibility: 'public',
    featured: false,
    sortOrder: 6,
    brandColorHex: '#334155',
    demoKind: 'api',
    demoSpec: {
      kind: 'api',
      title: 'Encrypt and blind-index',
      endpoints: [
        {
          method: 'POST',
          path: '/v1/encrypt',
          description: 'Encrypt a field',
          response: { ciphertext: 'v1:9f2c:41ba:6d…', keyId: 'k-2025-10' },
        },
        {
          method: 'POST',
          path: '/v1/blind-index',
          description: 'Derive a searchable blind index',
          response: { index: 'hmac-sha256:3c1f…' },
        },
      ],
    } as Record<string, unknown>,
    pricingModel: 'enterprise',
    pricingTiers: [{ name: 'Enterprise', priceUsd: null, cadence: 'year', features: ['BYOK', 'Audit exports', 'Support SLA'] }],
    stack: techStack([
      ['TypeScript', '5.9', 'SDK'],
      ['Postgres', '16', 'storage'],
      ['Node.js', '22 LTS', 'runtime'],
    ]),
    tags: ['encryption', 'security', 'privacy'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/vaulthouse', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/vaulthouse/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['sdk', 'key-service', 'cipher-engine', 'blind-index'],
      edges: [
        { from: 'sdk', to: 'key-service', label: 'fetch key' },
        { from: 'sdk', to: 'cipher-engine', label: 'encrypt' },
        { from: 'cipher-engine', to: 'blind-index', label: 'index' },
      ],
      summary: 'Keys are fetched per write, envelopes carry their key id, and blind indexes stay stable across rotations.',
    },
    featureFlags: { beta: false, waitlist: false, demo: false },
    customMetrics: [
      { key: 'rotation', label: 'Rotation time', value: 6, unit: 'min', isPublic: true },
      { key: 'overhead', label: 'Encrypt overhead', value: 0.4, unit: 'ms', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/vaulthouse',
    stars: 860,
    forks: 41,
    openIssues: 9,
    commits30d: 12,
    weeklyCommits12w: [4, 3, 5, 3, 2, 4, 3, 2, 3, 2, 2, 3],
    languages: { TypeScript: 96_000, SQL: 8_000 },
    uptime90dPct: 99.99,
    publishedDaysAgo: 610,
    descriptionMarkdown:
      'Vaulthouse keeps encryption orthogonal to your schema: ciphertext carries its key id, blind indexes survive rotation, and the SDK never sees plaintext keys on disk.',
  },
  {
    slug: 'edge-pulse',
    name: 'Edge Pulse',
    tagline: 'Privacy-respecting product analytics in one SQLite file',
    summary:
      'Cookieless daily rollups, no raw IPs, and a digest email that summarises the week without collecting personal data.',
    divisionSlug: 'operations',
    status: 'alpha',
    visibility: 'public',
    featured: false,
    sortOrder: 7,
    brandColorHex: '#b45309',
    demoKind: 'config',
    demoSpec: {
      kind: 'config',
      title: 'Rollup configuration',
      controls: [
        { key: 'retention', label: 'Retention (days)', type: 'range', min: 30, max: 365, defaultValue: 180 },
        { key: 'salt', label: 'Salt rotation', type: 'select', options: ['daily', 'weekly'], defaultValue: 'daily' },
      ],
      template: 'retention={{retention}}d salt={{salt}}',
    } as Record<string, unknown>,
    pricingModel: 'waitlist',
    pricingTiers: [{ name: 'Early access', priceUsd: null, cadence: 'forever', features: ['Waitlist only', 'Self-hosted'] }],
    stack: techStack([
      ['TypeScript', '5.9', 'ingest'],
      ['SQLite', '3.47', 'rollups'],
      ['Next.js', '15', 'dashboard'],
    ]),
    tags: ['analytics', 'privacy', 'cookieless'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/edge-pulse', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/edge-pulse/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['collector', 'salter', 'rollup-writer', 'digest'],
      edges: [
        { from: 'collector', to: 'salter', label: 'hash' },
        { from: 'salter', to: 'rollup-writer', label: 'aggregate' },
        { from: 'rollup-writer', to: 'digest', label: 'summarise' },
      ],
      summary: 'Events are hashed with a daily salt and folded into daily rows before storage.',
    },
    featureFlags: { beta: true, waitlist: true, demo: true },
    customMetrics: [
      { key: 'retention', label: 'Data retention', value: 180, unit: 'days', isPublic: true },
      { key: 'cookies', label: 'Cookies set', value: 0, unit: 'cookies', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/edge-pulse',
    stars: 1_510,
    forks: 96,
    openIssues: 27,
    commits30d: 52,
    weeklyCommits12w: [7, 8, 10, 9, 12, 14, 13, 16, 15, 18, 19, 22],
    languages: { TypeScript: 184_000, SQL: 12_000 },
    uptime90dPct: 99.94,
    publishedDaysAgo: 96,
    descriptionMarkdown:
      'Edge Pulse proves analytics do not require surveillance: raw events never leave the hashing step, and only daily aggregates reach disk.',
  },
  {
    slug: 'foundry-blueprint',
    name: 'Foundry Blueprint',
    tagline: 'A design contract your code cannot drift from',
    summary:
      'Turns a design system into machine-checkable constraints: tokens, spacing, type scale and contrast, enforced in CI and consumable by agents.',
    divisionSlug: 'product',
    status: 'live',
    visibility: 'public',
    featured: true,
    sortOrder: 8,
    brandColorHex: '#7c3aed',
    demoKind: 'config',
    demoSpec: {
      kind: 'config',
      title: 'Compile a design contract',
      controls: [
        { key: 'baseline', label: 'Spacing baseline (px)', type: 'range', min: 2, max: 8, defaultValue: 4 },
        { key: 'contrast', label: 'Contrast target', type: 'select', options: ['AA', 'AAA'], defaultValue: 'AA' },
      ],
      template: 'baseline={{baseline}}px contrast={{contrast}} rules={{rules}}',
    } as Record<string, unknown>,
    pricingModel: 'tiered_saas',
    pricingTiers: [
      { name: 'Studio', priceUsd: 0, cadence: 'forever', features: ['One contract', 'CLI checks', 'CI recipe'] },
      { name: 'Agency', priceUsd: 79, cadence: 'month', features: ['Unlimited contracts', 'Agent exports', 'Contrast reports'] },
    ],
    stack: techStack([
      ['TypeScript', '5.9', 'compiler'],
      ['Tailwind CSS', '3.4', 'token output'],
      ['Zod', '3.25', 'contract schema'],
    ]),
    tags: ['design-systems', 'tokens', 'accessibility'],
    links: [
      { label: 'Repository', url: 'https://github.com/atelier-foundry/foundry-blueprint', kind: 'repo' as const },
      { label: 'Documentation', url: '/projects/foundry-blueprint/docs', kind: 'docs' as const },
    ],
    architecture: {
      nodes: ['contract', 'parser', 'validator', 'emitters'],
      edges: [
        { from: 'contract', to: 'parser', label: 'load' },
        { from: 'parser', to: 'validator', label: 'check' },
        { from: 'validator', to: 'emitters', label: 'emit tokens' },
      ],
      summary: 'The contract is the source of truth; emitters produce CSS variables, a Tailwind preset and an agent-readable summary.',
    },
    featureFlags: { beta: false, waitlist: false, demo: true },
    customMetrics: [
      { key: 'contracts', label: 'Contracts compiled', value: 2_140, unit: 'contracts', isPublic: true },
      { key: 'violations', label: 'Violations caught', value: 38_600, unit: 'issues', isPublic: true },
    ],
    githubRepo: 'atelier-foundry/foundry-blueprint',
    stars: 980,
    forks: 47,
    openIssues: 6,
    commits30d: 41,
    weeklyCommits12w: [5, 6, 6, 8, 9, 9, 11, 10, 12, 13, 15, 16],
    languages: { TypeScript: 96_000, CSS: 14_000 },
    uptime90dPct: 99.98,
    publishedDaysAgo: 210,
    descriptionMarkdown:
      'Foundry Blueprint treats a design system as a compiler target: one contract in, tokens and enforceable rules out, with the same rules available to agents.',
  },
  {
    slug: 'quantum-ledger',
    name: 'Quantum Ledger',
    tagline: 'Double-entry accounting primitives (private draft)',
    summary: 'Unreleased double-entry ledger primitives. Private draft used to prove non-public work never leaks into public surfaces.',
    divisionSlug: 'operations',
    status: 'in_development',
    visibility: 'private',
    featured: false,
    sortOrder: 9,
    brandColorHex: '#4c1d95',
    demoKind: 'none',
    demoSpec: {},
    pricingModel: 'internal',
    pricingTiers: [],
    stack: techStack([['TypeScript', '5.9', 'prototype']]),
    tags: ['ledger', 'accounting'],
    links: [],
    architecture: { nodes: ['journal', 'accounts'], edges: [], summary: 'Draft; not published anywhere.' },
    featureFlags: { beta: true, waitlist: false, demo: false },
    customMetrics: [{ key: 'entries', label: 'Entries', value: 0, unit: 'rows', isPublic: false }],
    githubRepo: 'atelier-foundry/quantum-ledger',
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 7,
    weeklyCommits12w: [1, 0, 2, 1, 1, 2, 0, 1, 2, 1, 1, 2],
    languages: { TypeScript: 18_000 },
    uptime90dPct: 100,
    publishedDaysAgo: null,
    descriptionMarkdown: 'Private draft. Never shown in public directories, aggregates, sitemaps or agent manifests.',
  },
  {
    slug: 'omnilert-lab',
    name: 'Omnilert Lab',
    tagline: 'A production-minded publishing and engineering platform, built in the open',
    summary:
      'The source behind this site: a Next.js platform with a database-backed CMS, reviewed GitHub imports, project documentation, releases, roadmap, search and privacy-conscious public surfaces.',
    divisionSlug: 'product',
    status: 'in_development',
    visibility: 'public',
    contentOrigin: 'github',
    featured: true,
    sortOrder: 0,
    brandColorHex: '#2854d9',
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
      { label: 'Repository', url: 'https://github.com/omnilertlab/omnilertlab', kind: 'repo' as const },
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
    githubRepo: 'omnilertlab/omnilertlab',
    stars: 0,
    forks: 0,
    openIssues: 0,
    commits30d: 0,
    weeklyCommits12w: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    languages: {},
    uptime90dPct: 0,
    publishedDaysAgo: 0,
    descriptionMarkdown: `## The platform

Omnilert Lab is both the name of this engineering workspace and the software that powers it. This repository contains the public site, the authenticated editing console and the service layer beneath them.

## What is implemented

- **A real content model.** Projects, documentation, releases and roadmap entries are stored in LibSQL through Drizzle. Public reads are separated from private drafts.
- **A reviewed source workflow.** GitHub repositories can be discovered and imported as drafts. Publication remains a deliberate human action.
- **Accessible public surfaces.** Keyboard navigation, visible focus, semantic landmarks, reduced-motion behavior and automated WCAG checks are part of the delivery pipeline.
- **Operational boundaries.** Strict Content Security Policy, validated API input, audit history, rate limits and explicit local drivers keep a fresh installation usable without external credentials.

## What is not claimed

Repository popularity, uptime, customer outcomes and release history are only shown when real evidence has been imported. Empty metrics stay empty rather than becoming marketing copy.`,
  },
];

/** Slugs that are private drafts and must never appear publicly ([AUD-DAT-2]). */
export const PRIVATE_SEED_SLUGS = ['quantum-ledger'] as const;
/** Unlisted projects: reachable by direct link with `noindex` ([PRJ-2]). */
export const UNLISTED_SEED_SLUGS = ['aether-queue-cloud'] as const;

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
