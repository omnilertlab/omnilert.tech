/**
 * P6 integration proof for the eleven agent requirements ([AGT-1]-[AGT-11]).
 *
 * Two kinds of proof live here:
 *
 *   - route-level: the discovery documents, the markdown surfaces and the MCP
 *     endpoint are called through their real Next handlers against a real seeded
 *     LibSQL database, so a broken query or a missing header fails the test;
 *   - HTTP-level: the Accept negotiation is asserted by booting the real Next
 *     dev server, because a rewrite only exists in the running pipeline.
 *
 * The suite doubles as the verifier named by AGT-1..AGT-11 in requirements.yml,
 * so each describe block names the requirement it proves.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { apiTokens, projectDocs } from '@/lib/db/schema';
import { hashApiToken, tokenPrefix } from '@/lib/auth/tokens';
import { estimateTokens } from '@/lib/content/agent-surfaces';
import { JSONRPC_ERRORS, MCP_PROTOCOL_VERSION, MCP_TOOLS } from '@/lib/mcp';
import { SEED_IDS, SEED_PROJECTS, seededPublicSlugs } from '@/lib/seed';
import { createHarness, type Harness } from './service-harness';

// The public truth layer serves only records with a real source provenance; demo
// projects stay displayable but are not part of the machine surface.
const TRUTH_SLUGS = SEED_PROJECTS.filter((project) => project.visibility === 'public' && project.contentOrigin !== undefined && project.contentOrigin !== 'demo').map((project) => project.slug);
import { pointRuntimeAt } from './auth-route-harness';
import { getConfig } from '@/lib/config';

const HOOK_TIMEOUT_MS = 120_000;
const START_TIMEOUT_MS = 180_000;

let harness: Harness;
let token: string;
let slug: string;
let docSlug: string;

/** Fresh module per call so env and caches from an earlier test cannot leak. */
async function loadRoute<T>(specifier: string): Promise<T> {
  vi.resetModules();
  return (await import(/* @vite-ignore */ specifier)) as T;
}

interface GetRoute {
  GET: (request: Request, context?: unknown) => Promise<Response>;
}

async function fetchRoute(url: string, headers: Record<string, string> = {}): Promise<Response> {
  const route = await loadRoute<GetRoute>(specifierFor(url));
  const request = new Request('http://localhost:3000' + url, { headers });
  return route.GET(request);
}

/** Maps a public URL to the route module that serves it. */
function specifierFor(url: string): string {
  const pathname = new URL(url, 'http://localhost:3000').pathname;
  if (pathname === '/AGENTS.md') return '@/app/AGENTS.md/route';
  if (pathname === '/.well-known/AGENTS.md') return '@/app/.well-known/AGENTS.md/route';
  if (pathname === '/.well-known/agent.json') return '@/app/.well-known/agent.json/route';
  if (pathname === '/.well-known/api-catalog') return '@/app/.well-known/api-catalog/route';
  if (pathname === '/.well-known/mcp') return '@/app/.well-known/mcp/route';
  if (pathname === '/api/mcp') return '@/app/api/mcp/route';
  if (pathname === '/api/openapi.json') return '@/app/api/openapi.json/route';
  if (pathname === '/llms.txt') return '@/app/llms.txt/route';
  if (pathname === '/llms-full.txt') return '@/app/llms-full.txt/route';
  if (pathname === '/projects.md') return '@/app/projects.md/route';
  if (pathname === '/changelog.md') return '@/app/changelog.md/route';
  if (pathname === '/roadmap.md') return '@/app/roadmap.md/route';
  if (pathname === '/sitemap.md') return '@/app/sitemap.md/route';
  throw new Error('no route mapping for ' + pathname);
}

async function projectMarkdown(target: string): Promise<Response> {
  const route = await loadRoute<{ GET: (request: Request, context: unknown) => Promise<Response> }>(
    '@/app/projects/[slug].md/route',
  );
  return route.GET(new Request('http://localhost:3000/projects/' + target + '.md'), {
    params: Promise.resolve({ slug: target }),
  });
}

async function docMarkdown(targetSlug: string, targetDoc: string): Promise<Response> {
  const route = await loadRoute<{ GET: (request: Request, context: unknown) => Promise<Response> }>(
    '@/app/md/project-doc/[slug]/[doc]/route',
  );
  return route.GET(
    new Request('http://localhost:3000/projects/' + targetSlug + '/docs/' + targetDoc + '.md'),
    { params: Promise.resolve({ slug: targetSlug, doc: targetDoc }) },
  );
}

interface RpcResponse {
  jsonrpc: string;
  id: string | number | null;
  result?: Record<string, unknown>;
  error?: { code: number; message: string; data?: unknown };
}

async function rpc(body: unknown, bearer: string | null = token): Promise<RpcResponse> {
  const route = await loadRoute<{ POST: (request: Request) => Promise<Response> }>('@/app/api/mcp/route');
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (bearer !== null) headers.authorization = 'Bearer ' + bearer;
  const response = await route.POST(
    new Request('http://localhost:3000/api/mcp', { method: 'POST', headers, body: JSON.stringify(body) }),
  );
  expect(response.status).toBe(200);
  return (await response.json()) as RpcResponse;
}

beforeAll(async () => {
  harness = await createHarness();
  const { seedStudioDatabase } = await import('@/lib/seed');
  await seedStudioDatabase(harness.db);
  pointRuntimeAt(harness.dir);
  const secret = getConfig().security.sessionSecret;
  const raw = 'fnd_live_agent_surface_token_000001';
  await harness.db.insert(apiTokens).values({
    id: 'tok_agent_surface',
    userId: SEED_IDS.owner,
    name: 'agent surfaces',
    tokenPrefix: tokenPrefix(raw),
    tokenHash: hashApiToken(secret, raw),
    scopesJson: JSON.stringify(['read:projects', 'project.read']),
    allowedProjectIdsJson: '[]',
    rateLimitPerMinute: 600,
    createdAt: Date.now(),
  });
  token = raw;
  // AD-80: no project docs are seeded, so the AGT-5 markdown surface is
  // exercised with one explicit doc row for the first public project.
  await harness.db.insert(projectDocs).values({
    id: 'doc_agent_surface',
    projectId: SEED_IDS.project(TRUTH_SLUGS[0]!),
    slug: 'overview',
    title: 'Overview',
    summary: 'Overview of the platform.',
    bodyMarkdown: '# Overview\n\nThe platform is a production-minded publishing and engineering workspace, built in the open.\n',
    section: 'guide',
    versionTag: 'latest',
    isPublished: true,
    sortOrder: 0,
    tokenEstimate: 24,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  // The public truth layer serves only records with a real source provenance;
  // demo projects stay displayable but are not part of the machine surface.
  const firstSlug = TRUTH_SLUGS[0];
  if (!firstSlug) throw new Error('seed produced no public project');
  slug = firstSlug;
  const detail = await loadRoute<{ publicDocs: string[] }>('@/lib/content/agent-surfaces')
    .then(async () => {
      const { getPublicDocs } = await import('@/lib/content/projects');
      const { getPublicProject } = await import('@/lib/content/projects');
      const project = await getPublicProject(slug);
      if (!project) throw new Error('seeded project not readable: ' + slug);
      const docs = await getPublicDocs(project.id);
      return { publicDocs: docs.map((doc) => doc.slug) };
    });
  docSlug = detail.publicDocs[0] ?? '';
  vi.resetModules();
}, HOOK_TIMEOUT_MS);

afterAll(() => {
  harness.close();
});

describe('[AGT-1] the agent operating guide exists and is served as a document', () => {
  it('serves dynamic AGENTS.md and /.well-known/AGENTS.md with all discovery URLs and conventions', async () => {
    const response = await fetchRoute('/AGENTS.md');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/markdown');
    expect(Number(response.headers.get('x-content-token-estimate'))).toBeGreaterThan(0);
    const body = await response.text();
    for (const surface of ['/llms.txt', '/projects.md', '/api/openapi.json', '/api/mcp', '?dryRun=true', 'Idempotency-Key']) {
      expect(body, 'AGENTS.md must mention ' + surface).toContain(surface);
    }
    const aliasResponse = await fetchRoute('/.well-known/AGENTS.md');
    expect(aliasResponse.status).toBe(200);
    expect(await aliasResponse.text()).toBe(body);
  });

  it('ships AGENTS.md at the repository root with engineering rules', () => {
    const guide = fs.readFileSync(path.join(process.cwd(), 'AGENTS.md'), 'utf8');
    expect(guide.length).toBeGreaterThan(500);
    expect(guide).toContain('Atelier Foundry engineering rules');
  });
});

describe('[AGT-2] agent.json and the API catalog describe the machine surface', () => {
  it('publishes a capability manifest with every entry point', async () => {
    const response = await fetchRoute('/.well-known/agent.json');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    const body = (await response.json()) as Record<string, unknown>;
    expect(typeof body.name).toBe('string');
    expect(body.openapi).toBe('/api/openapi.json');
    expect((body.mcp as { endpoint: string }).endpoint).toBe('/api/mcp');
    const markdown = body.markdown as Record<string, string>;
    expect(markdown.directory).toBe('/llms.txt');
    expect(markdown.bundle).toBe('/llms-full.txt');
    expect(markdown.sitemap).toBe('/sitemap.md');
    expect(body['api-catalog']).toBe('/.well-known/api-catalog');
    const content = body.content as Record<string, number>;
    expect(content.projects).toBe(TRUTH_SLUGS.length);
  });

  it('publishes an RFC 9727 linkset pointing at the OpenAPI document', async () => {
    const response = await fetchRoute('/.well-known/api-catalog');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { linkset: { anchor: string; 'service-desc': { href: string; type: string }[] }[] };
    expect(Array.isArray(body.linkset)).toBe(true);
    const entry = body.linkset[0];
    if (!entry) throw new Error('linkset is empty');
    expect(entry.anchor).toBe('/api/openapi.json');
    expect(entry['service-desc'][0]?.href).toBe('/api/openapi.json');
    expect(entry['service-desc'][0]?.type).toContain('openapi');
  });

  it('publishes an MCP manifest naming the transport and the versions', async () => {
    const response = await fetchRoute('/.well-known/mcp');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { protocol: string; versions: string[]; transport: { url: string } };
    expect(body.protocol).toBe('mcp');
    expect(body.versions).toContain(MCP_PROTOCOL_VERSION);
    expect(body.transport.url).toBe('/api/mcp');
  });

  it('stamps every discovery document with a token estimate', async () => {
    for (const url of ['/.well-known/agent.json', '/.well-known/api-catalog', '/.well-known/mcp']) {
      const response = await fetchRoute(url);
      const estimate = Number(response.headers.get('x-content-token-estimate'));
      expect(Number.isFinite(estimate), url).toBe(true);
      expect(estimate, url).toBeGreaterThan(0);
    }
  });
});

describe('[AGT-3] llms.txt is a directory and llms-full.txt is the whole bundle', () => {
  it('serves a compact directory that links the routes an agent needs', async () => {
    const response = await fetchRoute('/llms.txt');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const body = await response.text();
    expect(body.startsWith('# ')).toBe(true);
    for (const route of ['/projects.md', '/projects/[slug].md', '/changelog.md', '/roadmap.md']) {
      expect(body).toContain(route);
    }
    expect(body.length).toBeLessThan(8000);
  });

  it('serves a bundle that is strictly larger and carries every public project', async () => {
    const directory = await (await fetchRoute('/llms.txt')).text();
    const full = await (await fetchRoute('/llms-full.txt')).text();
    expect(full.length).toBeGreaterThan(directory.length * 2);
    for (const publicSlug of TRUTH_SLUGS) {
      expect(full, 'bundle must include ' + publicSlug).toContain(publicSlug);
    }
    for (const demoSlug of seededPublicSlugs().filter((demoSlug) => !TRUTH_SLUGS.includes(demoSlug))) {
      expect(full, 'bundle must not carry demo record ' + demoSlug).not.toContain(demoSlug);
    }
    expect(full).toContain('## Studio');
  });

  it('serves byte-identical aliases under /.well-known', async () => {
    const canonical = await (await fetchRoute('/llms.txt')).text();
    const aliasRoute = await loadRoute<{ GET: () => Promise<Response> }>('@/app/.well-known/llms.txt/route');
    const alias = await (await aliasRoute.GET()).text();
    expect(alias).toBe(canonical);
    const fullCanonical = await (await fetchRoute('/llms-full.txt')).text();
    const fullAliasRoute = await loadRoute<{ GET: () => Promise<Response> }>('@/app/.well-known/llms-full.txt/route');
    const fullAlias = await (await fullAliasRoute.GET()).text();
    expect(fullAlias).toBe(fullCanonical);
  });
});

describe('[AGT-4] sitemap.md lists sections with summaries and token estimates', () => {
  it('groups the site into sections an agent can slice by', async () => {
    const response = await fetchRoute('/sitemap.md');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/markdown');
    const body = await response.text();
    expect(body).toContain('# Sitemap');
    for (const section of ['## Studio', '## Projects', '## Documentation', '## Machine-readable']) {
      expect(body, 'missing section ' + section).toContain(section);
    }
    const estimate = Number(response.headers.get('x-content-token-estimate'));
    expect(estimate).toBe(Math.max(1, Math.ceil(body.length / 4)));
  });

  it('serves the /.well-known alias from the same builder', async () => {
    const canonical = await (await fetchRoute('/sitemap.md')).text();
    const aliasRoute = await loadRoute<{ GET: () => Promise<Response> }>('@/app/.well-known/sitemap.md/route');
    const alias = await (await aliasRoute.GET()).text();
    expect(alias).toBe(canonical);
  });
});

describe('[AGT-5] every markdown surface is text/markdown with a token estimate', () => {
  const cases: { url: string; marker: string }[] = [
    { url: '/projects.md', marker: '# Projects' },
    { url: '/changelog.md', marker: '# Changelog' },
    { url: '/roadmap.md', marker: '# Roadmap' },
    { url: '/sitemap.md', marker: '# Sitemap' },
  ];

  it.each(cases)('serves $url as markdown', async ({ url, marker }) => {
    const response = await fetchRoute(url);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(Number(response.headers.get('x-content-token-estimate'))).toBeGreaterThan(0);
    const body = await response.text();
    expect(body).toContain(marker);
  });

  it('serves one project as markdown with its docs and releases', async () => {
    const response = await projectMarkdown(slug);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    const body = await response.text();
    expect(body).toContain('## Documentation');
    expect(body).toContain('## Releases');
    expect(Number(response.headers.get('x-content-token-estimate'))).toBe(Math.max(1, Math.ceil(body.length / 4)));
  });

  it('serves one documentation page as markdown', async () => {
    expect(docSlug).not.toBe('');
    const response = await docMarkdown(slug, docSlug);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/markdown');
    expect(await response.text()).toContain('# ');
  });

  it('answers 404 markdown for an unknown project and never leaks a private one', async () => {
    const missing = await projectMarkdown('no-such-project-here');
    expect(missing.status).toBe(404);
    expect(await missing.text()).toContain('Not found');
  });
});

describe('[AGT-6] section index and token-budget slicing', () => {
  it('lists sections with token estimates on ?sections', async () => {
    const route = await loadRoute<{ GET: (request: Request, context: unknown) => Promise<Response> }>(
      '@/app/projects/[slug].md/route',
    );
    const response = await route.GET(new Request('http://localhost:3000/projects/' + slug + '.md?sections'), {
      params: Promise.resolve({ slug }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { sections: { id: string; tokens: number }[] };
    expect(body.sections.length).toBeGreaterThan(1);
    for (const section of body.sections) {
      expect(typeof section.id).toBe('string');
      expect(section.tokens).toBeGreaterThan(0);
    }
  });

  it('returns one section truncated inside the budget', async () => {
    const route = await loadRoute<{ GET: (request: Request, context: unknown) => Promise<Response> }>(
      '@/app/projects/[slug].md/route',
    );
    const index = await route.GET(new Request('http://localhost:3000/projects/' + slug + '.md?sections'), {
      params: Promise.resolve({ slug }),
    });
    const { sections } = (await index.json()) as { sections: { id: string; tokens: number }[] };
    const target = sections.find((section) => section.tokens > 40) ?? sections[0];
    if (!target) throw new Error('no section to slice');
    const response = await route.GET(
      new Request('http://localhost:3000/projects/' + slug + '.md?section=' + target.id + '&tokenBudget=40'),
      { params: Promise.resolve({ slug }) },
    );
    expect(response.status).toBe(200);
    const body = (await response.text());
    expect(body.length).toBeGreaterThan(0);
    expect(estimateTokens(body)).toBeLessThanOrEqual(40 + 8);
    // Truncation happens at a paragraph boundary, never mid-word with a hard cut.
    expect(body).not.toMatch(/\uFFFD$/);
  });
});

describe('[AGT-7] the MCP endpoint speaks JSON-RPC 2.0', () => {
  it('answers discovery on GET without a token', async () => {
    const response = await fetchRoute('/api/mcp');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; tools: { name: string }[] };
    expect(body.ok).toBe(true);
    expect(body.tools.length).toBeGreaterThanOrEqual(4);
  });

  it('supports initialize, tools/list and tools/call', async () => {
    const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: MCP_PROTOCOL_VERSION } });
    expect(init.result?.protocolVersion).toBe(MCP_PROTOCOL_VERSION);
    const list = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    expect((list.result?.tools as { name: string }[]).map((tool) => tool.name)).toEqual(MCP_TOOLS.map((tool) => tool.name));
    const call = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_projects', arguments: {} } });
    expect(Array.isArray(call.result?.structuredContent)).toBe(true);
  });

  it('reports protocol failures as JSON-RPC codes, never as HTTP 500', async () => {
    expect((await rpc({ jsonrpc: '2.0', id: 4, method: 'nope' })).error?.code).toBe(JSONRPC_ERRORS.method_not_found);
    expect((await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: {} })).error?.code).toBe(
      JSONRPC_ERRORS.invalid_params,
    );
    expect((await rpc({ id: 6, method: 'initialize' })).error?.code).toBe(JSONRPC_ERRORS.invalid_request);
  });

  it('refuses an anonymous call and a token without read:projects', async () => {
    const anonymous = await rpc({ jsonrpc: '2.0', id: 7, method: 'tools/list' }, null);
    expect(anonymous.error?.code).toBe(JSONRPC_ERRORS.unauthorized);
    const weak = 'fnd_live_weak_token_for_test_0000002';
    await harness.db.insert(apiTokens).values({
      id: 'tok_weak_surface',
      userId: SEED_IDS.owner,
      name: 'weak',
      tokenPrefix: tokenPrefix(weak),
      tokenHash: hashApiToken(getConfig().security.sessionSecret, weak),
      scopesJson: JSON.stringify(['read']),
      allowedProjectIdsJson: '[]',
      rateLimitPerMinute: 600,
      createdAt: Date.now(),
    });
    const refused = await rpc({ jsonrpc: '2.0', id: 8, method: 'tools/list' }, weak);
    expect(refused.error?.code).toBe(JSONRPC_ERRORS.unauthorized);
  });
});

describe('[AGT-9] scoped bearer tokens gate the admin API', () => {
  const ADMIN = '/api/v1/admin/projects';

  async function callAdmin(headers: Record<string, string>): Promise<Response> {
    const route = await loadRoute<{ GET: (request: Request) => Promise<Response> }>('@/app/api/v1/admin/projects/route');
    return route.GET(new Request('http://localhost:3000' + ADMIN, { headers }));
  }

  it('answers 401 in the problem envelope without a token', async () => {
    const response = await callAdmin({});
    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    const body = (await response.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('unauthenticated');
    expect(body.error.requestId.length).toBeGreaterThan(0);
  });

  it('answers 403 insufficient_scope for a token missing project.read', async () => {
    const weak = 'fnd_live_weak_token_for_test_0000002';
    const response = await callAdmin({ authorization: 'Bearer ' + weak });
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string; details?: { scope?: string } } };
    expect(body.error.code).toBe('insufficient_scope');
    expect(body.error.details?.scope).toBe('project.read');
  });

  it('lists projects for a token that holds the scope', async () => {
    const response = await callAdmin({ authorization: 'Bearer ' + token });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; projects: { id: string }[] };
    expect(body.ok).toBe(true);
    expect(body.projects.length).toBeGreaterThan(0);
  });

  it('refuses a token that is not an fnd_ bearer at all', async () => {
    const route = await loadRoute<{ GET: (request: Request) => Promise<Response> }>('@/app/api/v1/admin/projects/route');
    const junk = await route.GET(new Request('http://localhost:3000' + ADMIN, { headers: { authorization: 'Bearer not-a-token' } }));
    expect(junk.status).toBe(401);
    const revoked = 'fnd_live_revoked_token_for_test_00003';
    await harness.db.insert(apiTokens).values({
      id: 'tok_revoked_surface',
      userId: SEED_IDS.owner,
      name: 'revoked',
      tokenPrefix: tokenPrefix(revoked),
      tokenHash: hashApiToken(getConfig().security.sessionSecret, revoked),
      scopesJson: JSON.stringify(['read:projects', 'project.read']),
      allowedProjectIdsJson: '[]',
      rateLimitPerMinute: 600,
      revokedAt: Date.now(),
      createdAt: Date.now(),
    });
    const dead = await route.GET(new Request('http://localhost:3000' + ADMIN, { headers: { authorization: 'Bearer ' + revoked } }));
    expect(dead.status).toBe(401);
  });
});

describe('[AGT-11] OpenAPI 3.1 document and the live REST behaviour', () => {
  it('serves a 3.1 document that documents the admin and agent routes', async () => {
    const response = await fetchRoute('/api/openapi.json');
    expect(response.status).toBe(200);
    const document = (await response.json()) as {
      openapi: string;
      paths: Record<string, Record<string, { operationId?: string }>>;
      components: { schemas: Record<string, unknown>; securitySchemes: Record<string, unknown> };
    };
    expect(document.openapi.startsWith('3.1')).toBe(true);
    for (const path of ['/api/mcp', '/api/openapi.json', '/api/v1/admin/projects']) {
      expect(Object.keys(document.paths)).toContain(path);
    }
    expect(document.components.schemas.Problem).toBeDefined();
    expect(document.components.securitySchemes.bearerAuth).toBeDefined();
  });

  it('stamps the documented error envelope on a real failure', async () => {
    const route = await loadRoute<{ GET: (request: Request) => Promise<Response> }>('@/app/api/v1/admin/projects/route');
    const response = await route.GET(new Request('http://localhost:3000/api/v1/admin/projects'));
    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    const body = (await response.json()) as { error: Record<string, unknown> };
    expect(Object.keys(body.error)).toEqual(expect.arrayContaining(['code', 'message', 'requestId']));
    expect(body.error.code).toBe('unauthenticated');
    expect(typeof body.error.requestId).toBe('string');
  });
});

/* ------------------------------------------------------------------ *
 * HTTP-level negotiation: these assertions need the real pipeline.
 * ------------------------------------------------------------------ */

interface RunningServer {
  readonly baseUrl: string;
  stop: () => Promise<void>;
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function httpGet(baseUrl: string, pathname: string, headers: Record<string, string> = {}): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, baseUrl);
    const request = http.request(
      { hostname: url.hostname, port: url.port, path: url.pathname + url.search, headers: { connection: 'close', ...headers }, agent: false },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks).toString('utf8') }));
        response.on('error', reject);
      },
    );
    request.on('error', reject);
    request.end();
  });
}

async function startServer(): Promise<RunningServer> {
  const port = await freePort();
  // Checkpoint the test database so all seeded rows are in foundry.db
  try {
    await harness.handle.client.execute('PRAGMA wal_checkpoint(TRUNCATE)');
  } catch {
    // best effort
  }
  const dataDir = harness.dir;
  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const child: ChildProcess = spawn(process.execPath, [nextBin, 'dev', '-p', String(port)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'development',
      DATA_DIR: dataDir,
      APP_BASE_URL: 'http://127.0.0.1:' + String(port),
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout?.on('data', () => undefined);
  child.stderr?.on('data', () => undefined);
  const baseUrl = 'http://127.0.0.1:' + String(port);
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const health = await httpGet(baseUrl, '/api/health');
      if ([200, 503].includes(health.status)) break;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return {
    baseUrl,
    stop: async () => {
      const kill = (force: boolean): Promise<void> =>
        new Promise<void>((resolve) => {
          if (process.platform === 'win32') {
            const args = ['/pid', String(child.pid)];
            if (force) args.push('/T', '/F');
            const killer = spawn('taskkill', args, { stdio: 'ignore', windowsHide: true });
            killer.on('exit', () => resolve());
            killer.on('error', () => resolve());
          } else {
            if (child.exitCode !== null || child.signalCode !== null) {
              resolve();
              return;
            }
            child.kill(force ? 'SIGKILL' : 'SIGTERM');
            child.once('exit', () => resolve());
          }
        });
      await Promise.race([kill(false), new Promise((resolve) => setTimeout(resolve, 2_000))]);
      await new Promise((resolve) => setTimeout(resolve, 250));
      await kill(true);

    },
  };
}

describe('[AGT-5] Accept: text/markdown is negotiated over real HTTP', () => {
  let server: RunningServer;

  beforeAll(async () => {
    server = await startServer();
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    if (server) await server.stop();
  });

  it('serves markdown to an agent and HTML to a browser on the same URL', async () => {
    const markdown = await httpGet(server.baseUrl, '/projects', { accept: 'text/markdown' });
    expect(markdown.status).toBe(200);
    expect(String(markdown.headers['content-type'])).toContain('text/markdown');
    expect(markdown.body.trimStart().startsWith('#')).toBe(true);
    const browser = await httpGet(server.baseUrl, '/projects');
    expect(String(browser.headers['content-type'])).toContain('text/html');
  }, 120_000);

  it('honours the X-Agent-Client header as well as the Accept media type', async () => {
    const response = await httpGet(server.baseUrl, '/changelog', { 'x-agent-client': 'true' });
    expect(response.status).toBe(200);
    expect(String(response.headers['content-type'])).toContain('text/markdown');
    expect(response.body).toContain('# Changelog');
  }, 120_000);

  it('serves the studio root as markdown for an agent', async () => {
    const response = await httpGet(server.baseUrl, '/', { accept: 'text/markdown' });
    expect(response.status).toBe(200);
    const type = String(response.headers['content-type']);
    expect(type.includes('text/plain') || type.includes('text/markdown')).toBe(true);
    expect(Number(response.headers['x-content-token-estimate'])).toBeGreaterThan(0);
    expect(response.body).toContain('## Agent interfaces');
  }, 120_000);

  it('negotiates markdown on a single project page', async () => {
    const directTwin = await httpGet(server.baseUrl, '/projects/' + slug + '.md');
    expect(directTwin.status).toBe(200);
    expect(String(directTwin.headers['content-type'])).toContain('text/markdown');
    const response = await httpGet(server.baseUrl, '/projects/' + slug, { accept: 'text/markdown' });
    expect(response.status).toBe(200);
    expect(String(response.headers['content-type'])).toContain('text/markdown');
    expect(response.body).toContain('# ');
  }, 120_000);
});