import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { projects, siteSettings } from '@/lib/db/schema';
import { resetDb } from '@/lib/db';
import { resetConfigCache } from '@/lib/config';
import { resetBlob } from '@/lib/blob';
import { resetKv } from '@/lib/kv';
import { SEED_PROJECTS, seedStudioDatabase } from '@/lib/seed';
import { createHarness, type Harness } from './service-harness';
import { pointRuntimeAt } from './auth-route-harness';

const HOOK_TIMEOUT_MS = 120_000;
type FlagName = 'publicSiteEnabled' | 'docsEnabled' | 'roadmapEnabled' | 'releasesEnabled';
type Flags = Partial<Record<FlagName, boolean>>;

interface GetRoute {
  GET(request: Request, context?: unknown): Promise<Response>;
}

let harness: Harness;
let previousDataDir: string | undefined;
let previousShowDemo: string | undefined;
let previousAppBaseUrl: string | undefined;

async function load<T>(specifier: string): Promise<T> {
  vi.resetModules();
  return (await import(/* @vite-ignore */ specifier)) as T;
}

async function setFlags(overrides: Flags): Promise<void> {
  const rows = await harness.db.select().from(siteSettings).limit(1);
  const row = rows[0];
  if (!row) throw new Error('expected seeded site settings');
  const current = JSON.parse(row.featureFlagsJson) as Record<string, boolean>;
  await harness.db
    .update(siteSettings)
    .set({ featureFlagsJson: JSON.stringify({ ...current, ...overrides }) })
    .where(eq(siteSettings.id, row.id));
}

function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children as ReactNode)];
}

function hrefs(node: ReactNode): string[] {
  return elements(node).flatMap((element) => typeof element.props.href === 'string' ? [element.props.href] : []);
}

function demoSlugs(): string[] {
  return SEED_PROJECTS.filter((project) => (project.contentOrigin ?? 'demo') === 'demo').map((project) => project.slug);
}

async function expectNotFound(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toMatchObject({ digest: expect.stringContaining('404') });
}

beforeEach(async () => {
  harness = await createHarness();
  await seedStudioDatabase(harness.db);
  previousDataDir = process.env.DATA_DIR;
  previousShowDemo = process.env.SHOW_DEMO_CONTENT;
  previousAppBaseUrl = process.env.APP_BASE_URL;
  pointRuntimeAt(harness.dir);
  process.env.SHOW_DEMO_CONTENT = 'true';
  resetConfigCache();
  resetKv();
  resetBlob();
  resetDb();
  vi.resetModules();
}, HOOK_TIMEOUT_MS);

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('next/headers');
  vi.doUnmock('geist/font/sans');
  vi.doUnmock('geist/font/mono');
  resetDb();
  resetKv();
  resetBlob();
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  if (previousShowDemo === undefined) delete process.env.SHOW_DEMO_CONTENT;
  else process.env.SHOW_DEMO_CONTENT = previousShowDemo;
  if (previousAppBaseUrl === undefined) delete process.env.APP_BASE_URL;
  else process.env.APP_BASE_URL = previousAppBaseUrl;
  resetConfigCache();
  harness.close();
  vi.resetModules();
});

describe('public feature-flag defaults and navigation', () => {
  it('seeds Tier A flags on and treats only explicit false as disabled', async () => {
    const rows = await harness.db.select().from(siteSettings).limit(1);
    expect(JSON.parse(rows[0]?.featureFlagsJson ?? '{}')).toMatchObject({
      publicSiteEnabled: true,
      docsEnabled: true,
      roadmapEnabled: true,
      releasesEnabled: true,
    });

    const { resolveFeatureFlags } = await load<typeof import('@/lib/services/settings')>('@/lib/services/settings');
    expect(resolveFeatureFlags({ docsEnabled: false })).toMatchObject({
      publicSiteEnabled: true,
      docsEnabled: false,
      roadmapEnabled: true,
      releasesEnabled: true,
    });

    await harness.db.update(siteSettings).set({ featureFlagsJson: '{}' }).where(eq(siteSettings.id, rows[0]!.id));
    const { default: DocsPage } = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/docs/page');
    expect(await DocsPage()).toBeDefined();
  });

  it('404s the public HTML layout when the public site is disabled', async () => {
    await setFlags({ publicSiteEnabled: false });
    const { default: PublicLayout } = await load<{
      default: (props: { children: ReactNode }) => Promise<ReactNode>;
    }>('@/app/(public)/layout');
    await expectNotFound(PublicLayout({ children: createElement('span', null, 'private') }));
  });

  it('removes disabled docs, roadmap and release links from navigation and footer', async () => {
    await setFlags({ docsEnabled: false, roadmapEnabled: false, releasesEnabled: false });
    const { default: PublicLayout } = await load<{
      default: (props: { children: ReactNode }) => Promise<ReactNode>;
    }>('@/app/(public)/layout');
    const tree = await PublicLayout({ children: createElement('span', null, 'public') });
    const all = elements(tree);
    const header = all.find((element) => Array.isArray(element.props.nav));
    expect(header).toBeDefined();
    const nav = header?.props.nav as { href: string }[];
    expect(nav.map((item) => item.href)).toEqual(['/projects', '/about']);
    // AD-80: the footer is a single quiet line with legal links only; it
    // never links to docs, roadmap or changelog.
    const footer = all.find((element) => typeof element.props.supportEmail === 'string');
    expect(footer).toBeDefined();
    expect(hrefs(tree)).not.toEqual(expect.arrayContaining(['/docs', '/roadmap', '/changelog']));
  });
});

describe('disabled documentation and roadmap surfaces', () => {
  it('404s every studio documentation reader and its metadata when docs are disabled', async () => {
    await setFlags({ docsEnabled: false });
    const docs = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/docs/page');
    const api = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/docs/api/page');
    const guide = await load<{
      default: (props: { params: Promise<{ slug: string }> }) => Promise<ReactNode>;
      generateMetadata: (props: { params: Promise<{ slug: string }> }) => Promise<unknown>;
    }>('@/app/(public)/docs/[slug]/page');
    const params = Promise.resolve({ slug: 'getting-started' });
    await expectNotFound(docs.default());
    await expectNotFound(api.default());
    await expectNotFound(guide.default({ params }));
    await expectNotFound(guide.generateMetadata({ params }));
  });

  it('404s project documentation readers and Markdown twins when docs are disabled', async () => {
    await setFlags({ docsEnabled: false });
    const reader = await load<{
      default: (props: { params: Promise<{ slug: string; docSlug: string }> }) => Promise<ReactNode>;
      generateMetadata: (props: { params: Promise<{ slug: string; docSlug: string }> }) => Promise<unknown>;
    }>('@/app/(public)/projects/[slug]/docs/[docSlug]/page');
    const params = Promise.resolve({ slug: 'edge-pulse', docSlug: 'installation' });
    await expectNotFound(reader.default({ params }));
    await expectNotFound(reader.generateMetadata({ params }));

    const guideTwin = await load<GetRoute>('@/app/docs/twin/[...path]/route');
    const guideResponse = await guideTwin.GET(new Request('http://studio.test/docs/getting-started.md'), {
      params: Promise.resolve({ path: ['getting-started.md'] }),
    });
    expect(guideResponse.status).toBe(404);
    expect(await guideResponse.text()).not.toContain('Getting started');

    const projectTwin = await load<GetRoute>('@/app/md/project-doc/[slug]/[doc]/route');
    const projectResponse = await projectTwin.GET(new Request('http://studio.test/projects/edge-pulse/docs/installation.md'), {
      params: Promise.resolve({ slug: 'edge-pulse', doc: 'installation' }),
    });
    expect(projectResponse.status).toBe(404);
    expect(await projectResponse.text()).not.toContain('Installation');
  });

  it('404s the roadmap reader and Markdown twin when roadmap is disabled', async () => {
    await setFlags({ roadmapEnabled: false });
    const page = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/roadmap/page');
    const route = await load<GetRoute>('@/app/roadmap.md/route');
    await expectNotFound(page.default());
    const response = await route.GET(new Request('http://studio.test/roadmap.md'));
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain('Roadmap');
  });

  it('filters disabled links from the API reference and homepage while keeping enabled documentation', async () => {
    await setFlags({ roadmapEnabled: false, releasesEnabled: false });
    const api = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/docs/api/page');
    const home = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/page');
    const about = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/about/page');
    const releaseRoadmap = await load<{ ReleaseRoadmap: unknown }>('@/components/release-roadmap');
    const apiTree = await api.default();
    expect(hrefs(apiTree)).not.toEqual(expect.arrayContaining(['/changelog.md', '/roadmap.md']));
    const homeTree = await home.default();
    expect(hrefs(homeTree)).toContain('/docs');
    expect(hrefs(homeTree)).not.toEqual(expect.arrayContaining(['/changelog']));
    expect(elements(homeTree).some((element) => element.type === releaseRoadmap.ReleaseRoadmap)).toBe(false);
    expect(hrefs(await about.default())).toContain('/docs');
  });

  it('removes disabled documentation calls to action from the homepage and about page', async () => {
    await setFlags({ docsEnabled: false });
    const home = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/page');
    const about = await load<{ default: () => Promise<ReactNode> }>('@/app/(public)/about/page');
    expect(hrefs(await home.default())).not.toContain('/docs');
    expect(hrefs(await about.default())).not.toContain('/docs');
  });
});

describe('public-site kill switch on machine-readable surfaces', () => {
  it('returns 404 without project data from exports, feeds and agent resources', async () => {
    await setFlags({ publicSiteEnabled: false });
    const request = () => new Request('http://studio.test/');
    const cases: Array<{ name: string; run: () => Promise<Response> }> = [
      { name: 'projects.csv', run: async () => (await load<GetRoute>('@/app/projects.csv/route')).GET(request()) },
      { name: 'projects.json', run: async () => (await load<GetRoute>('@/app/projects.json/route')).GET(request()) },
      { name: 'roadmap.md', run: async () => (await load<GetRoute>('@/app/roadmap.md/route')).GET(request()) },
      {
        name: 'guide markdown',
        run: async () => (await load<GetRoute>('@/app/docs/twin/[...path]/route')).GET(request(), {
          params: Promise.resolve({ path: ['getting-started.md'] }),
        }),
      },
      {
        name: 'project doc markdown',
        run: async () => (await load<GetRoute>('@/app/md/project-doc/[slug]/[doc]/route')).GET(request(), {
          params: Promise.resolve({ slug: 'edge-pulse', doc: 'installation' }),
        }),
      },
      { name: 'llms.txt', run: async () => (await load<GetRoute>('@/app/llms.txt/route')).GET(request()) },
      { name: 'llms-full.txt', run: async () => (await load<GetRoute>('@/app/llms-full.txt/route')).GET(request()) },
      { name: 'sitemap.md', run: async () => (await load<GetRoute>('@/app/sitemap.md/route')).GET(request()) },
      { name: 'AGENTS.md', run: async () => (await load<GetRoute>('@/app/AGENTS.md/route')).GET(request()) },
      { name: 'agent.json', run: async () => (await load<GetRoute>('@/app/.well-known/agent.json/route')).GET(request()) },
      { name: 'api-catalog', run: async () => (await load<GetRoute>('@/app/.well-known/api-catalog/route')).GET(request()) },
      { name: 'mcp manifest', run: async () => (await load<GetRoute>('@/app/.well-known/mcp/route')).GET(request()) },
      { name: 'search index', run: async () => (await load<GetRoute>('@/app/api/search-index/route')).GET(request()) },
      { name: 'openapi', run: async () => (await load<GetRoute>('@/app/api/openapi.json/route')).GET(request()) },
      { name: 'pulse', run: async () => (await load<GetRoute>('@/app/api/pulse/route')).GET(request()) },
      { name: 'mcp discovery', run: async () => (await load<GetRoute>('@/app/api/mcp/route')).GET(request()) },
      {
        name: 'project logo',
        run: async () => (await load<GetRoute>('@/app/api/projects/[slug]/logo/route')).GET(request(), {
          params: Promise.resolve({ slug: 'omnilert-lab' }),
        }),
      },
    ];

    for (const entry of cases) {
      const response = await entry.run();
      expect.soft(response.status, entry.name).toBe(404);
      const body = await response.text();
      expect.soft(body, entry.name).not.toContain('omnilert-lab');
      expect.soft(body, entry.name).not.toContain('edge-pulse');
    }
  });
});

describe('agent directories honour disabled content flags', () => {
  it('omits disabled docs, releases, roadmap and demo records from agent bundles', async () => {
    await setFlags({ docsEnabled: false, roadmapEnabled: false, releasesEnabled: false });
    const llms = await load<GetRoute>('@/app/llms.txt/route');
    const full = await load<GetRoute>('@/app/llms-full.txt/route');
    const sitemap = await load<GetRoute>('@/app/sitemap.md/route');
    const guide = await load<GetRoute>('@/app/AGENTS.md/route');
    const manifest = await load<GetRoute>('@/app/.well-known/agent.json/route');
    const catalog = await load<GetRoute>('@/app/.well-known/api-catalog/route');
    const mcpManifest = await load<GetRoute>('@/app/.well-known/mcp/route');
    const request = () => new Request('http://studio.test/');

    const directory = await (await llms.GET(request())).text();
    const bundle = await (await full.GET(request())).text();
    const semanticSitemap = await (await sitemap.GET(request())).text();
    const agentGuide = await (await guide.GET(request())).text();
    const manifestBody = await (await manifest.GET(request())).json() as {
      content: { guides: number };
      feeds: { changelog?: string };
    };
    const catalogBody = await (await catalog.GET(request())).text();
    const mcpBody = await (await mcpManifest.GET(request())).json() as { documentation?: string };

    for (const body of [directory, bundle, semanticSitemap, agentGuide]) {
      for (const slug of demoSlugs()) expect(body).not.toContain(slug);
    }
    for (const path of ['/docs/', '/changelog.md', '/roadmap.md']) expect(directory).not.toContain(path);
    for (const heading of ['### Documentation', '### Releases', '### Roadmap', '## Guides', '## Changelog']) {
      expect(bundle).not.toContain(heading);
    }
    for (const path of ['/docs/', '/roadmap', '/changelog']) expect(semanticSitemap).not.toContain(path);
    for (const token of ['/projects/[slug]/docs/', '/changelog.md', '/roadmap.md', 'get_changelog']) {
      expect(agentGuide).not.toContain(token);
    }
    expect(manifestBody.content.guides).toBe(0);
    expect(manifestBody.feeds.changelog).toBeUndefined();
    expect(catalogBody).not.toContain('/docs/api');
    expect(mcpBody.documentation).toBeUndefined();
  });
});

describe('disabled content in project exports and discovery', () => {
  it('omits disabled documentation and release projections from project machine surfaces', async () => {
    await setFlags({ docsEnabled: false, releasesEnabled: false });
    const markdownRoute = await load<GetRoute>('@/app/projects.md/route');
    const csvRoute = await load<GetRoute>('@/app/projects.csv/route');
    const jsonRoute = await load<GetRoute>('@/app/projects.json/route');
    const projectRoute = await load<GetRoute>('@/app/projects/[slug].md/route');
    const request = () => new Request('http://studio.test/');

    const markdown = await (await markdownRoute.GET(request())).text();
    expect(markdown).not.toContain('- docs:');
    expect(markdown).not.toContain(', releases:');

    const csv = await (await csvRoute.GET(request())).text();
    const founderRow = csv.split('\r\n').find((line) => line.startsWith('omnilert-lab,'));
    expect(founderRow).toBeDefined();
    expect(founderRow?.split(',')[4]).toBe('');
    expect(founderRow?.split(',')[5]).toBe('');

    const json = await (await jsonRoute.GET(request())).json() as {
      projects: Array<Record<string, unknown>>;
    };
    const founder = json.projects.find((project) => project.slug === 'omnilert-lab');
    expect(founder).toBeDefined();
    expect(founder).not.toHaveProperty('docsCount');
    expect(founder).not.toHaveProperty('releasesCount');

    const projectMarkdown = await (await projectRoute.GET(request(), {
      params: Promise.resolve({ slug: 'omnilert-lab' }),
    })).text();
    expect(projectMarkdown).not.toContain('## Documentation');
    expect(projectMarkdown).not.toContain('## Releases');

    const sectionIndex = await (await projectRoute.GET(new Request('http://studio.test/projects/omnilert-lab.md?sections'), {
      params: Promise.resolve({ slug: 'omnilert-lab' }),
    })).json() as { sections: Array<{ id: string }> };
    expect(sectionIndex.sections.map((section) => section.id)).not.toEqual(
      expect.arrayContaining(['documentation', 'releases']),
    );

    const disabledSection = await projectRoute.GET(new Request('http://studio.test/projects/omnilert-lab.md?section=documentation'), {
      params: Promise.resolve({ slug: 'omnilert-lab' }),
    });
    expect(disabledSection.status).toBe(404);
  });

  it('does not read disabled guides or project docs when building the sitemap', async () => {
    await setFlags({ docsEnabled: false, releasesEnabled: false });
    const content = await import('@/lib/content/projects');
    const guides = await import('@/lib/content/guides');
    const docsSpy = vi.spyOn(content, 'getPublicDocs');
    const guidesSpy = vi.spyOn(guides, 'listPublicGuides');
    const { default: sitemap } = await import('@/app/sitemap');

    const entries = await sitemap();
    expect(entries.some((entry) => entry.url.includes('/docs'))).toBe(false);
    expect(entries.some((entry) => entry.url.includes('/changelog'))).toBe(false);
    expect(docsSpy).not.toHaveBeenCalled();
    expect(guidesSpy).not.toHaveBeenCalled();
  });

  it('returns an empty sitemap before reading content when the public site is disabled', async () => {
    await setFlags({ publicSiteEnabled: false });
    const content = await import('@/lib/content/projects');
    const guides = await import('@/lib/content/guides');
    const projectsSpy = vi.spyOn(content, 'listPublicProjects');
    const docsSpy = vi.spyOn(content, 'getPublicDocs');
    const guidesSpy = vi.spyOn(guides, 'listPublicGuides');
    const { default: sitemap } = await import('@/app/sitemap');

    expect(await sitemap()).toEqual([]);
    expect(projectsSpy).not.toHaveBeenCalled();
    expect(docsSpy).not.toHaveBeenCalled();
    expect(guidesSpy).not.toHaveBeenCalled();
  });

  it('blocks search-engine crawling when the public site is disabled', async () => {
    await setFlags({ publicSiteEnabled: false });
    const { default: robots } = await import('@/app/robots');
    const result = await robots();
    expect(result.rules).toEqual([{ userAgent: '*', disallow: '/' }]);
    expect(result.sitemap).toBeUndefined();
  });

  it('omits disabled release and demo-project counts from the public pulse', async () => {
    await setFlags({ releasesEnabled: false });
    const { GET } = await load<GetRoute>('@/app/api/pulse/route');
    const response = await GET(new Request('http://studio.test/api/pulse'));
    expect(response.status).toBe(200);
    const body = await response.json() as Record<string, unknown>;
    expect(body).not.toHaveProperty('releasesPublished');
    expect(body.projectsPublished).toBe(8);
  });
});

describe('truthful project exports', () => {
  it('excludes demos and exports docs, releases and source provenance instead of synthetic scores', async () => {
    await harness.db
      .update(projects)
      .set({ name: '=HYPERLINK("http://evil.test","click")' })
      .where(eq(projects.slug, 'omnilert-lab'));
    const csvRoute = await load<GetRoute>('@/app/projects.csv/route');
    const jsonRoute = await load<GetRoute>('@/app/projects.json/route');
    const csvResponse = await csvRoute.GET(new Request('http://studio.test/projects.csv'));
    const jsonResponse = await jsonRoute.GET(new Request('http://studio.test/projects.json'));
    expect(csvResponse.status).toBe(200);
    expect(jsonResponse.status).toBe(200);
    const csv = await csvResponse.text();
    const payload = await jsonResponse.json() as {
      projects: Array<{
        slug: string;
        docsCount: number;
        releasesCount: number;
        contentOrigin: string;
        repository: string;
        githubSyncedAt: string | null;
      }>;
    };

    expect(csv.split('\r\n')[0]).toBe(
      'slug,name,status,featured,docs,releases,content_origin,repository,source_synced,stack,tags,canonical',
    );
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('omnilert-lab,');
    expect(csv).toContain('github,https://github.com/omnilertlab/omnilert.tech');
    expect(csv).not.toMatch(/stars|forks|open_issues/i);
    expect(JSON.stringify(payload)).not.toMatch(/stars|forks|openIssues/i);
    for (const slug of demoSlugs()) {
      expect(csv).not.toContain(slug);
      expect(JSON.stringify(payload)).not.toContain(slug);
    }
    const founderProject = payload.projects.find((project) => project.slug === 'omnilert-lab');
    expect(founderProject).toMatchObject({
      contentOrigin: 'github',
      repository: 'https://github.com/omnilertlab/omnilert.tech',
      githubSyncedAt: null,
    });
    expect(typeof founderProject?.docsCount).toBe('number');
    expect(typeof founderProject?.releasesCount).toBe('number');
  });
});

describe('MCP feature flags and demo exclusion', () => {
  const access = { scopes: ['read:projects'], allowedProjectIds: null, tokenLabel: 'feature-flag-test' };

  it('never lists or searches demo projects even when demo display is enabled', async () => {
    const mcp = await load<typeof import('@/lib/mcp')>('@/lib/mcp');
    const listed = await mcp.callMcpTool(harness.db, access, 'list_projects', { limit: 100 });
    const slugs = (listed.structuredContent as { slug: string }[]).map((project) => project.slug);
    expect(slugs).toContain('omnilert-lab');
    for (const slug of demoSlugs()) expect(slugs).not.toContain(slug);

    const searched = await mcp.callMcpTool(harness.db, access, 'search', { query: 'Edge Pulse' });
    expect(searched.structuredContent).toEqual([]);
    const resource = await mcp.handleJsonRpc(harness.db, access, {
      jsonrpc: '2.0', id: 2, method: 'resources/read', params: { uri: 'foundry://projects' },
    });
    expect(JSON.stringify(resource)).not.toContain('edge-pulse');
  });

  it('rejects direct MCP reads of demo projects', async () => {
    // AD-80: no demo project is seeded any more, so the rejection is exercised
    // with an explicit demo fixture row.
    await harness.db.insert(projects).values({
      id: 'demo_fixture',
      slug: 'demo-fixture',
      name: 'Demo Fixture',
      tagline: 'Demo',
      summary: 'Demo',
      contentOrigin: 'demo',
      visibility: 'public',
      publishedAt: 1,
      createdAt: 1,
      updatedAt: 1,
    });
    const mcp = await load<typeof import('@/lib/mcp')>('@/lib/mcp');
    await expect(mcp.callMcpTool(harness.db, access, 'get_project', { slug: 'demo-fixture' })).rejects.toMatchObject({
      code: mcp.JSONRPC_ERRORS.invalid_params,
    });
  });

  it('returns explicit MCP errors without data when the public site is disabled', async () => {
    await setFlags({ publicSiteEnabled: false });
    const mcp = await load<typeof import('@/lib/mcp')>('@/lib/mcp');
    const listed = await mcp.handleJsonRpc(harness.db, access, {
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_projects', arguments: {} },
    });
    const resource = await mcp.handleJsonRpc(harness.db, access, {
      jsonrpc: '2.0', id: 2, method: 'resources/read', params: { uri: 'foundry://projects' },
    });
    expect(listed).toMatchObject({ error: { code: mcp.JSONRPC_ERRORS.forbidden } });
    expect(resource).toMatchObject({ error: { code: mcp.JSONRPC_ERRORS.forbidden } });
    expect(JSON.stringify([listed, resource])).not.toContain('omnilert-lab');
  });

  it('hides release tools and release projections when releases are disabled', async () => {
    await setFlags({ releasesEnabled: false, docsEnabled: false });
    await harness.db.update(projects).set({ contentOrigin: 'manual' }).where(eq(projects.slug, 'edge-apis'));
    const mcp = await load<typeof import('@/lib/mcp')>('@/lib/mcp');
    await expect(mcp.callMcpTool(harness.db, access, 'get_changelog', { slug: 'edge-apis' })).rejects.toMatchObject({
      code: mcp.JSONRPC_ERRORS.forbidden,
    });
    const tools = await mcp.handleJsonRpc(harness.db, access, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const names = ((tools as { result: { tools: { name: string }[] } }).result.tools).map((tool) => tool.name);
    expect(names).not.toContain('get_changelog');
    const project = await mcp.callMcpTool(harness.db, access, 'get_project', { slug: 'edge-apis' });
    expect(project.structuredContent).not.toHaveProperty('latestRelease');
    expect(project.structuredContent).not.toHaveProperty('releasesCount');
    expect(project.structuredContent).not.toHaveProperty('docsCount');
  });

  it('does not expose derived health or disabled documentation links as MCP evidence', async () => {
    await setFlags({ docsEnabled: false });
    const mcp = await load<typeof import('@/lib/mcp')>('@/lib/mcp');
    const project = await mcp.callMcpTool(harness.db, access, 'get_project', { slug: 'omnilert-lab' });
    expect(project.structuredContent).not.toHaveProperty('healthScore');
    expect(project.structuredContent).not.toHaveProperty('healthGrade');
    const links = (project.structuredContent as { links: Array<{ kind?: string }> }).links;
    expect(links.every((link) => link.kind !== 'docs')).toBe(true);
  });
});

describe('disabled content stays out of client projections', () => {
  it('omits disabled counts and release data from directory, compare and explorer props', async () => {
    await setFlags({ docsEnabled: false, releasesEnabled: false });
    const directoryModule = await import('@/components/project-directory');
    const compareModule = await import('@/components/compare-matrix');
    const explorerModule = await import('@/app/(public)/tools/stack-explorer/explorer');
    const projectsPage = await import('@/app/(public)/projects/page');
    const explorerPage = await import('@/app/(public)/tools/stack-explorer/page');

    const projectsTree = await projectsPage.default({ searchParams: Promise.resolve({}) });
    const directory = elements(projectsTree).find((element) => element.type === directoryModule.ProjectDirectory);
    const compare = elements(projectsTree).find((element) => element.type === compareModule.CompareMatrix);
    expect(directory).toBeDefined();
    expect(compare).toBeDefined();
    for (const element of [directory, compare]) {
      const rows = element?.props.projects as Array<Record<string, unknown>>;
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row).not.toHaveProperty('docsCount');
        expect(row).not.toHaveProperty('releasesCount');
        expect(row).not.toHaveProperty('latestRelease');
      }
    }

    const explorerTree = await explorerPage.default({ searchParams: Promise.resolve({}) });
    const explorer = elements(explorerTree).find((element) => element.type === explorerModule.StackExplorer);
    expect(explorer).toBeDefined();
    const explorerRows = explorer?.props.projects as Array<Record<string, unknown>>;
    expect(explorerRows.length).toBeGreaterThan(0);
    for (const row of explorerRows) {
      expect(row).not.toHaveProperty('docsCount');
      expect(row).not.toHaveProperty('releasesCount');
    }
  });
});

describe('demo records never enter public machine surfaces', () => {
  it('excludes demos from roadmap, changelog, full agent bundles, search and project-doc twins', async () => {
    const demos = SEED_PROJECTS.filter((project) => (project.contentOrigin ?? 'demo') === 'demo');
    const request = () => new Request('http://studio.test/');
    const roadmap = await load<GetRoute>('@/app/roadmap.md/route');
    const changelog = await load<GetRoute>('@/app/changelog.md/route');
    const full = await load<GetRoute>('@/app/llms-full.txt/route');
    const searchIndex = await load<GetRoute>('@/app/api/search-index/route');
    const bodies = [
      await (await roadmap.GET(request())).text(),
      await (await changelog.GET(request())).text(),
      await (await full.GET(request())).text(),
      await (await searchIndex.GET(request())).text(),
    ];
    for (const body of bodies) {
      for (const demo of demos) {
        expect(body).not.toContain(demo.slug);
        expect(body).not.toContain(demo.name);
      }
    }

    const projectDoc = await load<GetRoute>('@/app/md/project-doc/[slug]/[doc]/route');
    const response = await projectDoc.GET(new Request('http://studio.test/projects/edge-pulse/docs/installation.md'), {
      params: Promise.resolve({ slug: 'edge-pulse', doc: 'installation' }),
    });
    expect(response.status).toBe(404);
  });
});

describe('public metadata and social images honor access policy', () => {
  it('404s social images when the public site is disabled and rejects demo project images', async () => {
    await setFlags({ publicSiteEnabled: false });
    const rootImage = await load<{ default: () => Promise<unknown> }>('@/app/opengraph-image');
    const projectImage = await load<{
      default: (props: { params: Promise<{ slug: string }> }) => Promise<unknown>;
    }>('@/app/(public)/projects/[slug]/opengraph-image');
    await expectNotFound(rootImage.default());
    await expectNotFound(projectImage.default({ params: Promise.resolve({ slug: 'omnilert-lab' }) }));

    await setFlags({ publicSiteEnabled: true });
    await expectNotFound(projectImage.default({ params: Promise.resolve({ slug: 'edge-pulse' }) }));
  });

  it('does not serialize the public entity graph while the public site is disabled', async () => {
    await setFlags({ publicSiteEnabled: false });
    vi.doMock('next/headers', () => ({ headers: async () => new Headers() }));
    vi.doMock('geist/font/sans', () => ({ GeistSans: { variable: '--font-geist-sans' } }));
    vi.doMock('geist/font/mono', () => ({ GeistMono: { variable: '--font-geist-mono' } }));
    const { default: RootLayout } = await load<{
      default: (props: { children: ReactNode }) => Promise<ReactNode>;
    }>('@/app/layout');
    const tree = await RootLayout({ children: createElement('span', null, 'private') });
    expect(elements(tree).some((element) => element.type === 'script' && element.props.type === 'application/ld+json')).toBe(false);
  });

  it('guards metadata for disabled sections and the public kill switch', async () => {
    await setFlags({ docsEnabled: false, roadmapEnabled: false, releasesEnabled: false });
    const docs = await load<{ generateMetadata?: () => Promise<unknown> }>('@/app/(public)/docs/page');
    const api = await load<{ generateMetadata?: () => Promise<unknown> }>('@/app/(public)/docs/api/page');
    const roadmap = await load<{ generateMetadata?: () => Promise<unknown> }>('@/app/(public)/roadmap/page');
    const changelog = await load<{ generateMetadata?: () => Promise<unknown> }>('@/app/(public)/changelog/page');
    for (const page of [docs, api, roadmap, changelog]) {
      expect(page.generateMetadata).toBeTypeOf('function');
      await expectNotFound(page.generateMetadata!());
    }

    await setFlags({ publicSiteEnabled: false, docsEnabled: true, roadmapEnabled: true, releasesEnabled: true });
    const projectsPage = await load<{ generateMetadata: () => Promise<unknown> }>('@/app/(public)/projects/page');
    const aboutPage = await load<{ generateMetadata: () => Promise<unknown> }>('@/app/(public)/about/page');
    const divisionPage = await load<{
      generateMetadata: (props: { params: Promise<{ divisionSlug: string }> }) => Promise<unknown>;
    }>('@/app/(public)/division/[divisionSlug]/page');
    const projectPage = await load<{
      generateMetadata: (props: { params: Promise<{ slug: string }> }) => Promise<unknown>;
    }>('@/app/(public)/projects/[slug]/page');
    const releasesPage = await load<{
      generateMetadata: (props: { params: Promise<{ slug: string }> }) => Promise<unknown>;
    }>('@/app/(public)/projects/[slug]/changelog/page');
    const explorerPage = await load<{ generateMetadata?: () => Promise<unknown> }>('@/app/(public)/tools/stack-explorer/page');
    await expectNotFound(projectsPage.generateMetadata());
    await expectNotFound(aboutPage.generateMetadata());
    await expectNotFound(divisionPage.generateMetadata({ params: Promise.resolve({ divisionSlug: 'infrastructure' }) }));
    await expectNotFound(projectPage.generateMetadata({ params: Promise.resolve({ slug: 'omnilert-lab' }) }));
    await expectNotFound(releasesPage.generateMetadata({ params: Promise.resolve({ slug: 'omnilert-lab' }) }));
    expect(explorerPage.generateMetadata).toBeTypeOf('function');
    await expectNotFound(explorerPage.generateMetadata!());
  });
});

describe('disabled content is not fetched or advertised', () => {
  it('does not fetch disabled homepage or project sections', async () => {
    await setFlags({ docsEnabled: false, roadmapEnabled: false, releasesEnabled: false });
    vi.doMock('next/headers', () => ({ headers: async () => new Headers() }));
    const content = await import('@/lib/content/projects');
    const changelogSpy = vi.spyOn(content, 'getPublicChangelog');
    const roadmapSpy = vi.spyOn(content, 'getPublicRoadmapForProjects');
    const docsSpy = vi.spyOn(content, 'getPublicDocs');
    const releasesSpy = vi.spyOn(content, 'getPublicReleases');
    const projectRoadmapSpy = vi.spyOn(content, 'getPublicRoadmap');
    const home = await import('@/app/(public)/page');
    const projectPage = await import('@/app/(public)/projects/[slug]/page');

    await home.default();
    await projectPage.default({ params: Promise.resolve({ slug: 'omnilert-lab' }) });
    expect(changelogSpy).not.toHaveBeenCalled();
    expect(roadmapSpy).not.toHaveBeenCalled();
    expect(docsSpy).not.toHaveBeenCalled();
    expect(releasesSpy).not.toHaveBeenCalled();
    expect(projectRoadmapSpy).not.toHaveBeenCalled();
  });

  it('removes disabled docs links and demo Markdown controls from project records', async () => {
    await setFlags({ docsEnabled: false });
    vi.doMock('next/headers', () => ({ headers: async () => new Headers() }));
    const projectPage = await import('@/app/(public)/projects/[slug]/page');
    // AD-80: the page is rendered for a real project now (edge-pulse is gone).
    // The Markdown control is demo-gated, not docs-gated, so its absence is
    // asserted on the demo ledger row below, not on this page.
    const tree = await projectPage.default({ params: Promise.resolve({ slug: 'edge-apis' }) });
    expect(hrefs(tree)).not.toContain('/projects/edge-apis/docs');

    const metadata = await projectPage.generateMetadata({ params: Promise.resolve({ slug: 'edge-apis' }) });
    expect(metadata.alternates).toEqual({
      canonical: '/projects/edge-apis',
      types: { 'text/markdown': '/projects/edge-apis.md' },
    });

    const ledgerModule = await import('@/components/project-ledger');
    const ledgerTree = ledgerModule.ProjectLedger({
      projects: [{
        slug: 'edge-pulse',
        name: 'Edge Pulse',
        tagline: 'Demonstration record',
        status: 'live',
        stack: [],
        contentOrigin: 'demo',
        githubSyncedAt: null,
        links: [],
      }],
    });
    expect(hrefs(ledgerTree)).not.toContain('/projects/edge-pulse.md');
  });
});
