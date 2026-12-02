/**
 * P7 integration proof for the public surfaces ([PUB-1], [PUB-4], [PUB-6],
 * [PUB-12], [PUB-13]).
 *
 * Three kinds of proof, one file:
 *   - the stack explorer's publication-record aggregates and its query-string
 *     contract, asserted against the real seeded portfolio;
 *   - the status page's data layer, asserted to read real tables and to say
 *     "not instrumented" where no source exists ([PUB-13] honesty rule);
 *   - the project directory and landing page contracts the brief names: seven
 *     sub-nav labels, the 3-project compare cap, the grid/table toggle.
 *
 * The suite doubles as the verifier named by PUB-4, PUB-6, PUB-12 and PUB-13 in
 * requirements.yml, so each describe block names the requirement it proves.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { analyticsRollups, aiRuns, webhookDeliveries, webhooksOutbound } from '@/lib/db/schema';
import { buildStatusSummary, componentStateLabel } from '@/lib/content/status';
import { layoutArchitecture, renderArchitectureSvg } from '@/lib/content/architecture';
import {
  aggregate,
  divisionFacets,
  filterProjects,
  languageFacets,
  languageShare,
  statusFacets,
  type ExplorerProject,
} from '@/lib/tools/stack-explorer';
import { MAX_COMPARE, toggleSelection } from '@/components/compare-matrix';
import { HealthBadge } from '@/components/ui/health-badge';
import { ReleaseRoadmap } from '@/components/release-roadmap';
import { createHarness, type Harness } from './service-harness';
import { seedStudioDatabase, seededPublicSlugs } from '@/lib/seed';
import { resetDb } from '@/lib/db';
import { resetConfigCache } from '@/lib/config';
import { resetKv } from '@/lib/kv';
import { resetBlob } from '@/lib/blob';

/**
 * The status data layer reads the process-wide handle (`getDb()`), the same one
 * the page uses, so a test that only built a harness handle would assert against
 * a different database than production code touches. Every harness is therefore
 * promoted to the process-wide singleton for the duration of the test, and torn
 * down afterwards.
 */
function useProcessDatabase(harness: Harness): void {
  process.env.DATA_DIR = harness.dir;
  // Config, KV, blob and the DB handle are all process-wide singletons; each one
  // must be dropped so the next read re-resolves them against the harness dir.
  resetConfigCache();
  resetKv();
  resetBlob();
  resetDb();
}

function dropProcessDatabase(previous: string | undefined): void {
  resetDb();
  resetKv();
  resetBlob();
  if (previous === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previous;
  resetConfigCache();
}

const REPO = process.cwd();

function readSource(relative: string): string {
  return fs.readFileSync(path.join(REPO, relative), 'utf8');
}

/** Deterministic publication records so aggregates are asserted without the database. */
function fixture(overrides: Partial<ExplorerProject> = {}): ExplorerProject {
  return {
    slug: 'fixture',
    name: 'Fixture',
    tagline: 'a fixture project',
    status: 'live',
    divisionSlug: 'infrastructure',
    divisionName: 'Infrastructure',
    stack: ['TypeScript', 'SQLite'],
    languages: [{ name: 'TypeScript', percentage: 80 }, { name: 'SQL', percentage: 20 }],
    tags: ['queue'],
    docsCount: 2,
    releasesCount: 3,
    hasArchitecture: true,
    ...overrides,
  };
}

describe('PUB-12: the stack explorer aggregates truthful publication records', () => {
  it('sums documentation, releases and architecture over exactly the selected members', () => {
    const projects = [
      fixture({ slug: 'a', docsCount: 2, releasesCount: 3, hasArchitecture: true }),
      fixture({ slug: 'b', docsCount: 5, releasesCount: 0, hasArchitecture: false, languages: [{ name: 'Rust', percentage: 100 }], divisionSlug: 'labs' }),
    ];
    expect(aggregate(projects)).toEqual({
      projectCount: 2,
      documentedProjects: 2,
      totalDocs: 7,
      releasedProjects: 1,
      totalReleases: 3,
      architectureCount: 1,
    });
  });

  it('reports zeroes for an empty selection instead of NaN', () => {
    expect(aggregate([])).toEqual({
      projectCount: 0,
      documentedProjects: 0,
      totalDocs: 0,
      releasedProjects: 0,
      totalReleases: 0,
      architectureCount: 0,
    });
  });

  it('ORs facets inside a dimension and ANDs across dimensions', () => {
    const projects = [
      fixture({ slug: 'a', divisionSlug: 'infrastructure', languages: [{ name: 'Rust', percentage: 100 }] }),
      fixture({ slug: 'b', divisionSlug: 'labs', languages: [{ name: 'Go', percentage: 100 }] }),
      fixture({ slug: 'c', divisionSlug: 'infrastructure', languages: [{ name: 'Go', percentage: 100 }] }),
    ];
    const rustOrGo = filterProjects(projects, { languages: ['Rust', 'Go'], divisions: [], statuses: [], query: '' });
    expect(rustOrGo.map((project) => project.slug).sort()).toEqual(['a', 'b', 'c']);

    const goInInfra = filterProjects(projects, { languages: ['Go'], divisions: ['infrastructure'], statuses: [], query: '' });
    expect(goInInfra.map((project) => project.slug)).toEqual(['c']);
  });

  it('matches the text query against name, tagline and tags', () => {
    const projects = [fixture({ slug: 'a', name: 'Aether Queue', tagline: 'durable jobs', tags: ['x'] }), fixture({ slug: 'b', name: 'Other', tagline: 'nothing', tags: ['durable'] })];
    expect(filterProjects(projects, { languages: [], divisions: [], statuses: [], query: 'aether' }).map((p) => p.slug)).toEqual(['a']);
    expect(filterProjects(projects, { languages: [], divisions: [], statuses: [], query: 'DURABLE' }).map((p) => p.slug).sort()).toEqual(['a', 'b']);
    expect(filterProjects(projects, { languages: [], divisions: [], statuses: [], query: '   ' }).length).toBe(2);
  });

  it('builds facet counts from the data, not from a hard-coded list', () => {
    const projects = [
      fixture({ slug: 'a', divisionSlug: 'infrastructure', divisionName: 'Infrastructure' }),
      fixture({ slug: 'b', divisionSlug: 'infrastructure', divisionName: 'Infrastructure' }),
      fixture({ slug: 'c', divisionSlug: 'labs', divisionName: 'Labs', status: 'beta' }),
    ];
    expect(languageFacets(projects)).toEqual([{ value: 'SQL', label: 'SQL', count: 3 }, { value: 'TypeScript', label: 'TypeScript', count: 3 }]);
    expect(divisionFacets(projects)).toEqual([
      { value: 'infrastructure', label: 'Infrastructure', count: 2 },
      { value: 'labs', label: 'Labs', count: 1 },
    ]);
    expect(statusFacets(projects).map((facet) => facet.value)).toEqual(['beta', 'live']);
  });

  it('computes publication-record aggregates inside the filtered selection', () => {
    const projects = [
      fixture({ slug: 'low', docsCount: 1, releasesCount: 0, hasArchitecture: false, status: 'live', divisionSlug: 'infrastructure', languages: [{ name: 'Rust', percentage: 100 }] }),
      fixture({ slug: 'mid', docsCount: 3, releasesCount: 2, hasArchitecture: true, status: 'beta', divisionSlug: 'labs', languages: [{ name: 'Go', percentage: 100 }] }),
      fixture({ slug: 'top', docsCount: 5, releasesCount: 4, hasArchitecture: true, status: 'live', divisionSlug: 'infrastructure', languages: [{ name: 'Rust', percentage: 100 }] }),
    ];
    const selected = filterProjects(projects, { languages: ['Rust'], divisions: ['infrastructure'], statuses: ['live'], query: '' });
    expect(selected.map((project) => project.slug)).toEqual(['low', 'top']);
    expect(aggregate(selected)).toEqual({
      projectCount: 2,
      documentedProjects: 2,
      totalDocs: 6,
      releasedProjects: 1,
      totalReleases: 4,
      architectureCount: 1,
    });
  });

  it('counts the documentation, releases and architecture records that are present', () => {
    expect(aggregate([fixture({ docsCount: 3, releasesCount: 4, hasArchitecture: true })])).toEqual({
      projectCount: 1,
      documentedProjects: 1,
      totalDocs: 3,
      releasedProjects: 1,
      totalReleases: 4,
      architectureCount: 1,
    });
  });

  it('does not infer publication records from project metadata', () => {
    expect(aggregate([fixture({ docsCount: 0, releasesCount: 0, hasArchitecture: false })])).toEqual({
      projectCount: 1,
      documentedProjects: 0,
      totalDocs: 0,
      releasedProjects: 0,
      totalReleases: 0,
      architectureCount: 0,
    });
  });

  it('normalises language share across multiple project records', () => {
    const share = languageShare([
      fixture({ languages: [{ name: 'A', percentage: 60 }, { name: 'B', percentage: 40 }] }),
      fixture({ languages: [{ name: 'A', percentage: 20 }, { name: 'C', percentage: 80 }] }),
    ]);
    expect(share).toEqual([
      { value: 'A', label: 'A', count: 40 },
      { value: 'C', label: 'C', count: 40 },
      { value: 'B', label: 'B', count: 20 },
    ]);
  });

  it('normalises the language share to whole percents', () => {
    const share = languageShare([fixture({ languages: [{ name: 'A', percentage: 60 }, { name: 'B', percentage: 40 }] })]);
    expect(share).toEqual([{ value: 'A', label: 'A', count: 60 }, { value: 'B', label: 'B', count: 40 }]);
    expect(languageShare([])).toEqual([]);
  });

  it('reads its filters from the query string so the no-JS form works', () => {
    const page = readSource('src/app/(public)/tools/stack-explorer/page.tsx');
    // The form posts method="get" to this route, so the page must read these names.
    expect(page).toContain('params.language');
    expect(page).toContain('params.division');
    expect(page).toContain('params.status');
    expect(page).toContain('params.q');
    const explorer = readSource('src/app/(public)/tools/stack-explorer/explorer.tsx');
    expect(explorer).toContain('method="get"');
    expect(explorer).toContain('action="/tools/stack-explorer"');
    // A checkbox group is the no-JS control, so the names must be repeated ones.
    expect(explorer).toContain('name="language"');
    expect(explorer).toContain('name="division"');
    expect(explorer).toContain('name="status"');
  });

  it('keeps every control keyboard reachable with a visible focus ring', () => {
    const explorer = readSource('src/app/(public)/tools/stack-explorer/explorer.tsx');
    const focusRings = explorer.match(/focus-visible:outline/g)?.length ?? 0;
    // Search, submit, reset, and the checkbox wrappers.
    expect(focusRings).toBeGreaterThanOrEqual(3);
    expect(explorer).not.toContain('tabIndex={-1}');
    expect(explorer).not.toContain('autoFocus');
  });

  it('computes the same publication-record aggregates a browser would, against the seeded portfolio', async () => {
    const previousDataDir = process.env.DATA_DIR;
    const harness = await createHarness();
    try {
      await seedStudioDatabase(harness.db);
      useProcessDatabase(harness);
      const [{ listPublicProjects }, { getPublicDivisions }] = await Promise.all([
        import('@/lib/content/projects'),
        import('@/lib/content/studio'),
      ]);
      const [listed, divisions] = await Promise.all([listPublicProjects(), getPublicDivisions()]);
      const divisionById = new Map(divisions.map((division) => [division.id, division]));
      const projects: ExplorerProject[] = listed.map((project) => {
        const division = project.divisionId === null ? undefined : divisionById.get(project.divisionId);
        return {
          slug: project.slug,
          name: project.name,
          tagline: project.tagline,
          status: project.status,
          divisionSlug: division?.slug ?? '',
          divisionName: division?.name ?? 'Unassigned',
          stack: project.stack,
          languages: project.languages.map((language) => ({ name: language.name, percentage: language.percentage })),
          tags: project.tags,
          docsCount: project.docsCount,
          releasesCount: project.releasesCount,
          hasArchitecture: project.architecture.nodes.length > 0,
        };
      });

      expect(projects.length).toBeGreaterThan(0);
      expect(projects.map((project) => project.slug).sort()).toEqual([...seededPublicSlugs()].sort());
      expect(aggregate(projects)).toEqual({
        projectCount: projects.length,
        documentedProjects: projects.filter((project) => (project.docsCount ?? 0) > 0).length,
        totalDocs: projects.reduce((sum, project) => sum + (project.docsCount ?? 0), 0),
        releasedProjects: projects.filter((project) => (project.releasesCount ?? 0) > 0).length,
        totalReleases: projects.reduce((sum, project) => sum + (project.releasesCount ?? 0), 0),
        architectureCount: projects.filter((project) => project.hasArchitecture).length,
      });
    } finally {
      dropProcessDatabase(previousDataDir);
      harness.close();
    }
  });
});

describe('PUB-13: the status page only claims what it can measure', () => {
  let harness: Harness;
  let previousDataDir: string | undefined;

  beforeEach(async () => {
    previousDataDir = process.env.DATA_DIR;
    harness = await createHarness();
    await seedStudioDatabase(harness.db);
    useProcessDatabase(harness);
  });

  afterEach(() => {
    dropProcessDatabase(previousDataDir);
    harness.close();
  });

  it('probes the real database, KV and blob drivers', async () => {
    const summary = await buildStatusSummary();
    const byKey = new Map(summary.components.map((component) => [component.key, component]));
    expect(byKey.get('database')?.state).toBe('operational');
    expect(byKey.get('database')?.measured).toBe(true);
    expect(byKey.get('database')?.detail).toContain('migration');
    // The KV and blob probes really write and read; under the memory driver they pass.
    expect(byKey.get('kv')?.state).toBe('operational');
    expect(byKey.get('kv')?.latencyMs).not.toBeNull();
    expect(byKey.get('blob')?.state).toBe('operational');
    expect(byKey.get('blob')?.detail).toContain('put/get/delete');
  });

  it('never claims a GitHub component state it cannot observe', async () => {
    const summary = await buildStatusSummary();
    const github = summary.components.find((component) => component.key === 'github');
    expect(github).toBeDefined();
    expect(github?.measured).toBe(false);
    expect(github?.state).toBe('not-configured');
    expect(github?.detail).toContain('never polls GitHub');
  });

  it('reports the AI component from the run ledger, not from configuration', async () => {
    const before = (await buildStatusSummary()).components.find((component) => component.key === 'ai');
    expect(before?.measured).toBe(false);
    expect(before?.state).toBe('not-configured');

    await harness.db.insert(aiRuns).values({
      id: 'run-1',
      projectId: null,
      kind: 'enrich',
      provider: 'mock',
      model: 'mock-model',
      mode: 'mock',
      cacheKey: 'key-1',
      promptTokens: 10,
      completionTokens: 20,
      costUsd: 0,
      status: 'succeeded',
      requestJson: '{}',
      responseJson: '{}',
      errorMessage: '',
      actorLabel: 'test',
      durationMs: 12,
      createdAt: Date.now(),
    });

    const after = (await buildStatusSummary()).components.find((component) => component.key === 'ai');
    expect(after?.measured).toBe(true);
    expect(after?.state).toBe('operational');
  });

  it('counts the webhook delivery ledger and its success rate', async () => {
    const now = Date.now();
    await harness.db.insert(webhooksOutbound).values({
      id: 'wh-1',
      name: 'Release broadcaster',
      url: 'https://example.test/hook',
      secretCiphertext: '',
      eventsJson: '["release.published"]',
      isActive: true,
      failureCount: 0,
      createdAt: now,
      updatedAt: now,
    });
    await harness.db.insert(webhookDeliveries).values([
      { id: 'd-1', webhookId: 'wh-1', event: 'release.published', idempotencyKey: 'k1', payloadJson: '{}', requestHeadersJson: '{}', responseStatus: 200, responseBody: '', attempt: 1, durationMs: 20, succeededAt: now, failedAt: null, nextRetryAt: null, createdAt: now },
      { id: 'd-2', webhookId: 'wh-1', event: 'release.published', idempotencyKey: 'k2', payloadJson: '{}', requestHeadersJson: '{}', responseStatus: 500, responseBody: '', attempt: 1, durationMs: 30, succeededAt: null, failedAt: now, nextRetryAt: null, createdAt: now },
    ]);

    const summary = await buildStatusSummary();
    expect(summary.webhooks.totalDeliveries).toBe(2);
    expect(summary.webhooks.successRatePct).toBe(50);
    expect(summary.webhooks.deliveries).toHaveLength(2);
    expect(summary.webhooks.deliveries[0]?.webhookName).toBe('Release broadcaster');
    const webhooks = summary.components.find((component) => component.key === 'webhooks');
    expect(webhooks?.state).toBe('degraded');
    expect(webhooks?.measured).toBe(true);
  });

  it('says the ledger is empty rather than printing a fake 100%', async () => {
    const summary = await buildStatusSummary();
    expect(summary.webhooks.totalDeliveries).toBe(0);
    expect(summary.webhooks.successRatePct).toBeNull();
    expect(summary.webhooks.reason).toContain('no delivery has been recorded');
    const webhooks = summary.components.find((component) => component.key === 'webhooks');
    expect(webhooks?.state).toBe('not-configured');
  });

  it('builds the 90-day bars from analytics rollups and marks gaps as unrecorded', async () => {
    const now = Date.UTC(2026, 5, 15, 12, 0, 0);
    const day = '2026-06-14';
    await harness.db.insert(analyticsRollups).values({
      id: 'roll-1',
      day,
      path: '/projects',
      projectId: null,
      pageviews: 42,
      uniqueVisitors: 7,
      ctaClicks: 0,
      referrersJson: '{}',
      countriesJson: '{}',
      createdAt: now,
      updatedAt: now,
    });

    const summary = await buildStatusSummary(now);
    expect(summary.uptime.source).toBe('measured');
    expect(summary.uptime.days).toHaveLength(90);
    const recorded = summary.uptime.days.filter((entry) => entry.recorded);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.day).toBe(day);
    expect(recorded[0]?.pageviews).toBe(42);
    // 89 days without a rollup row are gaps, not perfect days.
    expect(summary.uptime.days.filter((entry) => !entry.recorded)).toHaveLength(89);
  });

  it('reports uptime as unavailable when nothing has been recorded', async () => {
    const summary = await buildStatusSummary();
    expect(summary.uptime.source).toBe('unavailable');
    expect(summary.uptime.reason).toContain('no analytics rollup row');
    expect(summary.uptime.days.every((entry) => !entry.recorded)).toBe(true);
  });

  it('derives the AI cache hit rate from repeated cache keys in the window', async () => {
    const now = Date.now();
    const base = {
      projectId: null,
      kind: 'enrich',
      provider: 'mock',
      model: 'mock-model',
      mode: 'mock',
      promptTokens: 1,
      completionTokens: 1,
      costUsd: 0,
      status: 'succeeded',
      requestJson: '{}',
      responseJson: '{}',
      errorMessage: '',
      actorLabel: 'test',
      durationMs: 1,
    } as const;
    await harness.db.insert(aiRuns).values([
      { ...base, id: 'r1', cacheKey: 'shared', createdAt: now - 3000 },
      { ...base, id: 'r2', cacheKey: 'shared', createdAt: now - 2000 },
      { ...base, id: 'r3', cacheKey: 'unique', createdAt: now - 1000 },
    ]);

    const summary = await buildStatusSummary(now);
    expect(summary.aiCache.stats.runs).toBe(3);
    expect(summary.aiCache.stats.hits).toBe(1);
    expect(summary.aiCache.stats.hitRatePct).toBe(33.3);
  });

  it('exposes the sync-run table from the AI run ledger and labels its source', async () => {
    const now = Date.now();
    await harness.db.insert(aiRuns).values({
      id: 'r1', projectId: null, kind: 'polish', provider: 'mock', model: 'mock-model', mode: 'mock', cacheKey: 'k',
      promptTokens: 5, completionTokens: 6, costUsd: 0, status: 'succeeded', requestJson: '{}', responseJson: '{}',
      errorMessage: '', actorLabel: 'test', durationMs: 44, createdAt: now,
    });
    const summary = await buildStatusSummary(now);
    expect(summary.syncRuns.totalRuns).toBe(1);
    expect(summary.syncRuns.runs[0]?.kind).toBe('polish');
    expect(summary.syncRuns.runs[0]?.durationMs).toBe(44);
    const page = readSource('src/app/(public)/status/page.tsx');
    expect(page).toContain('AI run ledger');
  });

  it('labels every component state with a human word', () => {
    expect(componentStateLabel('operational')).toBe('Operational');
    expect(componentStateLabel('degraded')).toBe('Degraded');
    expect(componentStateLabel('down')).toBe('Down');
    expect(componentStateLabel('not-configured')).toBe('Not configured');
  });

  it('renders an unavailable block as a sentence, never as a green bar', () => {
    const page = readSource('src/app/(public)/status/page.tsx');
    expect(page).toContain('uptime-unavailable');
    expect(page).toContain('Not instrumented');
    expect(page).toContain('gaps in the record, not');
  });
});

describe('PUB-4: the project landing page matches the brief', () => {
  it('offers exactly the seven sub-nav labels the brief names', () => {
    const page = readSource('src/app/(public)/projects/[slug]/page.tsx');
    const block = page.slice(page.indexOf('const SUBNav_ITEMS'), page.indexOf('];', page.indexOf('const SUBNav_ITEMS')));
    const labels = [...block.matchAll(/label: "([^"]+)"/g)].map((match) => match[1]);
    expect(labels).toEqual(['Overview', 'Architecture', 'Demo', 'Docs', 'Roadmap', 'Releases', 'Ecosystem']);
  });

  it('gives every sub-nav label a real section to scroll to', () => {
    const page = readSource('src/app/(public)/projects/[slug]/page.tsx');
    for (const id of ['overview', 'architecture', 'demo', 'docs', 'roadmap', 'releases', 'ecosystem']) {
      expect(page, 'missing section id: ' + id).toContain('id="' + id + '"');
    }
  });

  it('renders the architecture diagram with an accessible companion table', () => {
    const page = readSource('src/app/(public)/projects/[slug]/page.tsx');
    expect(page).toContain('architecture-diagram');
    expect(page).toContain('architecture-table');
    expect(page).toContain('<caption');
    // The table must describe components and their connections, not just echo names.
    expect(page).toContain('Connections');
    expect(page).toContain('scope="row"');
  });

  it('renders the demo runner only when the project records steps', () => {
    const page = readSource('src/app/(public)/projects/[slug]/page.tsx');
    expect(page).toContain('DemoRunner');
    expect(page).toContain('project.demoSpec.kind === "none"');
    const runner = readSource('src/components/demo-runner.tsx');
    expect(runner).toContain('data-testid="demo-runner"');
    expect(runner).toContain('if (spec.kind === "none") return null;');
  });

  it('keeps the sub-nav keyboard operable with one roving tab stop', () => {
    const subnav = readSource('src/components/project-subnav.tsx');
    expect(subnav).toContain('role="tablist"');
    expect(subnav).toContain('role="tab"');
    expect(subnav).toContain('tabIndex={index === focusIndex ? 0 : -1}');
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      expect(subnav, 'missing key handler for ' + key).toContain(key);
    }
    expect(subnav).toContain('aria-selected');
  });

  it('builds a diagram from the seeded architecture instead of an empty one', () => {
    // The regression this guards: the content schema used to describe layers/mermaid
    // while the seed wrote nodes/edges, so every project rendered zero components.
    const layout = layoutArchitecture(
      ['producer', 'log', 'scheduler', 'worker', 'dead-letter'],
      [
        { from: 'producer', to: 'log', label: 'append' },
        { from: 'log', to: 'scheduler', label: 'lease' },
        { from: 'scheduler', to: 'worker', label: 'dispatch' },
        { from: 'worker', to: 'dead-letter', label: 'exhausted retries' },
      ],
    );
    expect(layout.nodes).toHaveLength(5);
    expect(layout.edges).toHaveLength(4);
    const svg = renderArchitectureSvg(layout, 'Aether Queue');
    expect(svg.match(/<rect /g)?.length).toBe(5);
  });

  it('parses the stored architecture shape the seed writes', async () => {
    const harness = await createHarness();
    try {
      await seedStudioDatabase(harness.db);
      const { getPublicProject } = await import('@/lib/content/projects');
      const { SEED_PROJECTS } = await import('@/lib/seed/sample-projects');
      const seeded = SEED_PROJECTS.find((project) => project.visibility === 'public' && project.architecture.nodes.length > 0);
      expect(seeded).toBeDefined();
      const project = await getPublicProject(seeded!.slug);
      expect(project).not.toBeNull();
      expect(project!.architecture.nodes.length).toBe(seeded!.architecture.nodes.length);
      expect(project!.architecture.edges.length).toBe(seeded!.architecture.edges.length);
      expect(project!.architecture.summary).toBe(seeded!.architecture.summary);
    } finally {
      harness.close();
    }
  });
});

describe('public content stays database-backed', () => {
  it('uses founder and studio settings instead of hard-coded identity on About', () => {
    const about = readSource('src/app/(public)/about/page.tsx');
    expect(about).toContain('{studio.founderName}');
    expect(about).toContain('{studio.founderBio}');
    expect(about).toContain('{studio.studioName}');
    expect(about).not.toContain('Four practices');
    expect(about).not.toContain('Mehrshad Hamavandy');
    expect(about).not.toContain('Omnilert Lab');
  });

  it('builds project metadata from the editable founder profile', () => {
    const projects = readSource('src/app/(public)/projects/page.tsx');
    expect(projects).toContain('generateMetadata');
    expect(projects).toContain('getStudioProfile');
    expect(projects).toContain('studio.founderName');
    expect(projects).not.toContain('Mehrshad Hamavandy');
  });
});

describe('PUB-6: the directory and comparison matrix match the brief', () => {
  it('enforces the three-project cap in the state reducer, not just the button', () => {
    expect(MAX_COMPARE).toBe(3);
    let selection: string[] = [];
    selection = toggleSelection(selection, 'a');
    selection = toggleSelection(selection, 'b');
    selection = toggleSelection(selection, 'c');
    expect(selection).toEqual(['a', 'b', 'c']);
    // A fourth is a no-op even if a caller bypasses the disabled button.
    selection = toggleSelection(selection, 'd');
    expect(selection).toEqual(['a', 'b', 'c']);
    // Deselecting frees a slot.
    selection = toggleSelection(selection, 'b');
    expect(selection).toEqual(['a', 'c']);
    selection = toggleSelection(selection, 'd');
    expect(selection).toEqual(['a', 'c', 'd']);
  });

  it('uses the shared focus-trapping dialog for the comparison drawer', () => {
    const compare = readSource('src/components/compare-matrix.tsx');
    const modal = readSource('src/components/ui/dialog.tsx');
    expect(compare).toContain('import { Modal } from "@/components/ui/dialog"');
    expect(compare).toContain('aria-haspopup="dialog"');
    expect(compare).toContain('contentTestId="compare-drawer"');
    expect(compare).toContain('initialFocusRef={panelRef}');
    expect(compare).toContain('returnFocusRef={triggerRef}');
    expect(modal).toContain('<Dialog.Root');
    expect(modal).toContain('onCloseAutoFocus');
  });

  it('offers a grid and a table presentation of the same rows', () => {
    const directory = readSource('src/components/project-directory.tsx');
    expect(directory).toContain('directory-grid');
    expect(directory).toContain('directory-table');
    expect(directory).toContain('type="radio"');
    expect(directory).toContain('view-toggle');
    const page = readSource('src/app/(public)/projects/page.tsx');
    expect(page).toContain('ProjectDirectory');
    expect(page).toContain('CompareMatrix');
  });

  it('keeps the CSV and JSON export links the brief requires', () => {
    const page = readSource('src/app/(public)/projects/page.tsx');
    expect(page).toContain('/projects.csv');
    expect(page).toContain('/projects.json');
  });

  it('round-trips every export route over real data', async () => {
    const previousDataDir = process.env.DATA_DIR;
    const harness = await createHarness();
    try {
      await seedStudioDatabase(harness.db);
      useProcessDatabase(harness);
      const csv = await import('@/app/projects.csv/route');
      const json = await import('@/app/projects.json/route');
      const csvResponse = await csv.GET();
      expect(csvResponse.status).toBe(200);
      expect(csvResponse.headers.get('content-type')).toContain('text/csv');
      const csvBody = await csvResponse.text();
      expect(csvBody.split('\n').filter((line) => line.trim().length > 0).length).toBeGreaterThan(1);

      const jsonResponse = await json.GET();
      expect(jsonResponse.status).toBe(200);
      const payload = (await jsonResponse.json()) as { count: number; projects: Array<{ slug: string; markdown: string }> };
      expect(payload.count).toBe(payload.projects.length);
      expect(payload.projects.length).toBeGreaterThan(0);
      // Every row advertises its own markdown twin, which is what the directory links.
      for (const row of payload.projects) expect(row.markdown).toBe('/projects/' + row.slug + '.md');
    } finally {
      dropProcessDatabase(previousDataDir);
      harness.close();
    }
  });
});

describe('DSN-10: health and release states have non-colour cues', () => {
  it('pairs health, prerelease and roadmap badges with decorative icons', () => {
    const globals = globalThis as unknown as { React?: unknown };
    const previousReact = globals.React;
    globals.React = { createElement };
    try {
      const health = renderToStaticMarkup(createElement(HealthBadge, { score: 95 }));
      expect(health).toContain('<svg');
      expect(health).toContain('aria-hidden="true"');
      expect(health).toContain('Health grade A, score 95 out of 100');

      const preview = renderToStaticMarkup(createElement(ReleaseRoadmap, {
        releases: [{
          id: 'release-1',
          projectSlug: 'fixture',
          projectName: 'Fixture',
          version: '1.0.0-rc.1',
          title: 'Release candidate',
          isPrerelease: true,
          releasedAt: new Date('2026-01-01T00:00:00.000Z'),
        }],
        roadmap: [{
          id: 'roadmap-1',
          projectSlug: 'fixture',
          projectName: 'Fixture',
          title: 'Next milestone',
          description: 'A public roadmap item.',
          status: 'in_progress',
          quarterLabel: '2026-Q1',
        }],
      }));
      expect(preview.match(/<svg/g)).toHaveLength(4);
    } finally {
      if (previousReact === undefined) delete globals.React;
      else globals.React = previousReact;
    }
  });
});