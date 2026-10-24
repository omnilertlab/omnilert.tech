/**
 * Seeded releases ([PRJ-8]): 18 published releases with categorised change lists.
 */
import type { NewProjectReleaseRow } from '@/lib/db/schema';

export interface SeedRelease {
  readonly projectSlug: string;
  readonly version: string;
  readonly title: string;
  readonly daysAgo: number;
  readonly isPrerelease: boolean;
  readonly added: readonly string[];
  readonly changed: readonly string[];
  readonly fixed: readonly string[];
  readonly security: readonly string[];
  readonly breaking: readonly string[];
}

export const SEED_RELEASES: readonly SeedRelease[] = [
  {
    projectSlug: 'aether-queue',
    version: '1.4.0',
    title: 'Dead-letter replay and lease fuzzing',
    daysAgo: -12,
    isPrerelease: false,
    added: ['Dead-letter replay with byte-for-byte payload fidelity', 'Lease duration is now per-queue instead of global'],
    changed: ['Scheduler batches leases to cut SQLite write contention by 38%'],
    fixed: ['Fixed a race where an expired lease could be re-dispatched twice'],
    security: ['Hardened signature verification for control-plane webhooks'],
    breaking: [],
  },
  {
    projectSlug: 'aether-queue',
    version: '1.3.0',
    title: 'Per-queue rate ceilings',
    daysAgo: -58,
    isPrerelease: false,
    added: ['Per-queue rate ceilings with burst allowance'],
    changed: ['Worker registration reports build metadata'],
    fixed: [],
    security: ['Fixed metrics under-reporting on graceful shutdown'],
    breaking: [],
  },
  {
    projectSlug: 'aether-queue',
    version: '1.2.0',
    title: 'Durable producer acknowledgements',
    daysAgo: -140,
    isPrerelease: false,
    added: ['Producers now wait for an fsync acknowledgement by default'],
    changed: [],
    fixed: ['Fixed a deadlock when two compactions overlapped'],
    security: [],
    breaking: ['Default lease duration changed from 30s to 60s'],
  },
  {
    projectSlug: 'chronicle-db',
    version: '0.9.2',
    title: 'Branch merge fidelity',
    daysAgo: -20,
    isPrerelease: false,
    added: ['Branch merges copy only divergent pages'],
    changed: ['Query planner reports page-level statistics'],
    fixed: ['Fixed checksum validation for pages above 4 MiB'],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'chronicle-db',
    version: '0.9.0',
    title: 'Time-travel queries',
    daysAgo: -88,
    isPrerelease: true,
    added: ['Query any historical commit by id'],
    changed: ['Compaction is now incremental'],
    fixed: [],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'chronicle-db',
    version: '0.8.4',
    title: 'Crash recovery hardening',
    daysAgo: -150,
    isPrerelease: false,
    added: ['Recovery replays from the last durable page boundary'],
    changed: [],
    fixed: ['Fixed a torn-write window during compaction'],
    security: ['Rejected pages with mismatched CRCs before decoding'],
    breaking: [],
  },
  {
    projectSlug: 'specter-eval',
    version: '0.6.0',
    title: 'Rubric scorers and CI tolerance',
    daysAgo: -9,
    isPrerelease: false,
    added: ['Rubric scorers with per-case weights', 'Tolerance flag for sampling drift'],
    changed: ['Runner aborts early when the daily budget is exhausted'],
    fixed: ['Fixed token accounting for streamed completions'],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'specter-eval',
    version: '0.5.2',
    title: 'Baseline diff view',
    daysAgo: -46,
    isPrerelease: false,
    added: ['Side-by-side diff between the current run and the accepted baseline'],
    changed: [],
    fixed: ['Fixed flaky ordering of scorer results in exports'],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'specter-eval',
    version: '0.5.0',
    title: 'Golden datasets',
    daysAgo: -104,
    isPrerelease: true,
    added: ['Datasets are versioned and pinned per run'],
    changed: ['Scorer registration by name'],
    fixed: [],
    security: [],
    breaking: ['The run payload schema changed; regenerate stored baselines'],
  },
  {
    projectSlug: 'lattice-ui',
    version: '2.3.0',
    title: 'Density modes',
    daysAgo: -16,
    isPrerelease: false,
    added: ['Compact and comfortable density tokens', 'Focus ring tokens overridable per theme'],
    changed: ['Primitives accept an asChild slot'],
    fixed: ['Fixed popover focus restoration after Escape'],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'lattice-ui',
    version: '2.2.0',
    title: 'Token-only colours',
    daysAgo: -72,
    isPrerelease: false,
    added: ['Every component reads colour from tokens'],
    changed: [],
    fixed: ['Removed inline colour fallbacks that broke dark mode'],
    security: [],
    breaking: ['Deprecated hard-coded hex props on legacy components'],
  },
  {
    projectSlug: 'lattice-ui',
    version: '2.1.0',
    title: 'Keyboard navigation parity',
    daysAgo: -130,
    isPrerelease: false,
    added: ['Menu, dialog and tabs share one keyboard contract'],
    changed: ['Automated contrast checks run in CI'],
    fixed: [],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'wireframe-mcp',
    version: '0.5.0',
    title: 'Streamable HTTP transport',
    daysAgo: -11,
    isPrerelease: false,
    added: ['Hosted streamable HTTP transport alongside stdio', 'Shared token palettes per workspace'],
    changed: ['Tool schemas are generated from a single source of truth'],
    fixed: [],
    security: ['Rejected unauthenticated tool calls on the hosted transport'],
    breaking: [],
  },
  {
    projectSlug: 'wireframe-mcp',
    version: '0.4.0',
    title: 'Baseline linter',
    daysAgo: -52,
    isPrerelease: false,
    added: ['Layout linter for the 4px baseline and contrast targets'],
    changed: [],
    fixed: ['Fixed region overlap detection on nested grids'],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'wireframe-mcp',
    version: '0.3.0',
    title: 'Palette tool',
    daysAgo: -118,
    isPrerelease: true,
    added: ['Semantic palette tool', 'Twelve layout primitives'],
    changed: [],
    fixed: [],
    security: [],
    breaking: ['The layout tool output shape changed; clients must read region ids'],
  },
  {
    projectSlug: 'vaulthouse',
    version: '1.2.0',
    title: 'Blind index rotation',
    daysAgo: -34,
    isPrerelease: false,
    added: ['Index keys can rotate without downtime', 'Progress reporting per table'],
    changed: ['Ciphertext carries an explicit version prefix'],
    fixed: ['Fixed tag verification for truncated payloads'],
    security: ['Rotated keys are rejected immediately after retirement'],
    breaking: [],
  },
  {
    projectSlug: 'vaulthouse',
    version: '1.1.0',
    title: 'Envelope format',
    daysAgo: -210,
    isPrerelease: false,
    added: ['Envelope format with key ids'],
    changed: [],
    fixed: [],
    security: [],
    breaking: [],
  },
  {
    projectSlug: 'edge-pulse',
    version: '0.4.0',
    title: 'Daily salt rotation',
    daysAgo: -41,
    isPrerelease: true,
    added: ['Daily salt rotation for visitor deduplication', 'CSV export with formula-injection protection'],
    changed: ['Rollup writer batches a full day in one transaction'],
    fixed: ['Fixed a double-count when a request was retried'],
    security: [],
    breaking: [],
  },
];

/** Renders the categorised change lists as release-note Markdown. */
function releaseBody(release: SeedRelease): string {
  const groups: [string, readonly string[]][] = [
    ['Added', release.added],
    ['Changed', release.changed],
    ['Fixed', release.fixed],
    ['Security', release.security],
    ['Breaking', release.breaking],
  ];
  return groups
    .filter(([, items]) => items.length > 0)
    .map(([heading, items]) => '### ' + heading + '\n\n' + items.map((item) => '- ' + item).join('\n'))
    .join('\n\n');
}

/** Builds project_releases rows for a seed run. */
export function buildReleaseRows(projectIdBySlug: ReadonlyMap<string, string>, now: number): NewProjectReleaseRow[] {
  const rows: NewProjectReleaseRow[] = [];
  SEED_RELEASES.forEach((release, index) => {
    const projectId = projectIdBySlug.get(release.projectSlug);
    if (!projectId) return;
    const releasedAt = now - release.daysAgo * 86_400_000;
    rows.push({
      id: 'rel_' + String(index + 1).padStart(3, '0') + '_' + release.version.replace(/[^0-9a-z]/gi, ''),
      projectId,
      version: release.version,
      title: release.title,
      bodyMarkdown: releaseBody(release),
      addedJson: JSON.stringify(release.added),
      changedJson: JSON.stringify(release.changed),
      fixedJson: JSON.stringify(release.fixed),
      securityJson: JSON.stringify(release.security),
      breakingJson: JSON.stringify(release.breaking),
      isPrerelease: release.isPrerelease,
      isPublished: true,
      compareUrl: 'https://github.com/atelier-foundry/' + release.projectSlug + '/compare/v' + release.version,
      releasedAt,
      createdAt: releasedAt,
      updatedAt: releasedAt,
    });
  });
  return rows;
}
