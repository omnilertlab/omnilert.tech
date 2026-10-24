/**
 * P5 integration proof [AGT-7], [AGT-9], [AGT-11].
 *
 * The MCP endpoint is driven over its real handler with real API tokens: protocol
 * errors carry JSON-RPC codes at HTTP 200, each tool answers from public content,
 * a token's project allow-list narrows results, and the OpenAPI document is checked
 * against the route files on disk in both directions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { apiTokens, users } from '@/lib/db/schema';
import { createUser } from '@/lib/auth/service';
import { createApiToken } from '@/lib/auth/tokens';
import { API_ROUTES, buildOpenApiDocument, OPENAPI_VERSION } from '@/lib/openapi';
import { JSONRPC_ERRORS, MCP_PROTOCOL_VERSION, MCP_TOOLS } from '@/lib/mcp';
import { countDocumentedRoutes, routeFilesUnderApi } from './openapi-route-inventory';
import { createHarness, type Harness } from './service-harness';
import { pointRuntimeAt } from './auth-route-harness';

const HOOK_TIMEOUT_MS = 120_000;
const SECRET = 'mcp-test-session-secret-value-long-enough';

let harness: Harness;
let token: string;

interface RpcResponse {
  jsonrpc: string;
  id: string | number | null;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

async function loadRoute<T>(specifier: string): Promise<T> {
  vi.resetModules();
  return (await import(/* @vite-ignore */ specifier)) as T;
}

async function rpc(body: unknown, bearer: string | null = token): Promise<RpcResponse> {
  const route = await loadRoute<{ POST: (request: Request) => Promise<Response> }>('@/app/api/mcp/route');
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (bearer !== null) headers.authorization = 'Bearer ' + bearer;
  const request = new Request('http://localhost:3000/api/mcp', { method: 'POST', headers, body: JSON.stringify(body) });
  const response = await route.POST(request);
  expect(response.status).toBe(200);
  return (await response.json()) as RpcResponse;
}

beforeEach(async () => {
  harness = await createHarness();
  pointRuntimeAt(harness.dir);
  process.env.SESSION_SECRET = SECRET;
  vi.resetModules();
  const user = await createUser(harness.db, {
    email: 'agent@studio.test',
    displayName: 'Agent',
    role: 'editor',
    password: 'correct-horse-battery-staple',
  });
  const issued = await createApiToken(harness.db, SECRET, { userId: user.id, name: 'MCP reader', scopes: ['read:projects'] });
  token = issued.token;
}, HOOK_TIMEOUT_MS);

afterEach(() => {
  delete process.env.SESSION_SECRET;
  harness.close();
  vi.resetModules();
});

describe('AGT-7: MCP discovery and protocol', () => {
  it('publishes a discovery document listing the four tools', async () => {
    const route = await loadRoute<{ GET: (request: Request) => Promise<Response> }>('@/app/api/mcp/route');
    const response = await route.GET(new Request('http://localhost:3000/api/mcp'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; protocolVersion: string; tools: { name: string }[] };
    expect(body.ok).toBe(true);
    expect(body.protocolVersion).toBe(MCP_PROTOCOL_VERSION);
    expect(body.tools.map((tool) => tool.name).sort()).toEqual(['get_changelog', 'get_project', 'list_projects', 'search']);
  });

  it('initializes, lists tools and calls list_projects', async () => {
    const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: MCP_PROTOCOL_VERSION } });
    expect(init.result?.protocolVersion).toBe(MCP_PROTOCOL_VERSION);
    expect((init.result?.serverInfo as { name: string }).name).toBe('atelier-foundry');
    const list = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const tools = list.result?.tools as { name: string; inputSchema: Record<string, unknown> }[];
    expect(tools.map((tool) => tool.name)).toEqual(MCP_TOOLS.map((tool) => tool.name));
    for (const tool of tools) expect(tool.inputSchema).toHaveProperty('type', 'object');
    const call = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_projects', arguments: { limit: 5 } } });
    const structured = call.result?.structuredContent as { slug: string }[];
    expect(Array.isArray(structured)).toBe(true);
    for (const project of structured) expect(typeof project.slug).toBe('string');
  });

  it('answers -32601 for an unknown method and -32602 for malformed params', async () => {
    const unknown = await rpc({ jsonrpc: '2.0', id: 'a', method: 'tools/nope' });
    expect(unknown.error?.code).toBe(JSONRPC_ERRORS.method_not_found);
    const badParams = await rpc({ jsonrpc: '2.0', id: 'b', method: 'tools/call', params: { arguments: {} } });
    expect(badParams.error?.code).toBe(JSONRPC_ERRORS.invalid_params);
    const badTool = await rpc({ jsonrpc: '2.0', id: 'c', method: 'tools/call', params: { name: 'nope', arguments: {} } });
    expect(badTool.error?.code).toBe(JSONRPC_ERRORS.method_not_found);
    const badEnvelope = await rpc({ id: 'd', method: 'initialize' });
    expect(badEnvelope.error?.code).toBe(JSONRPC_ERRORS.invalid_request);
  });

  it('returns a JSON-RPC error, not a 500, when a tool fails', async () => {
    const missing = await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_project', arguments: { slug: 'no-such-project' } } });
    expect(missing.error?.code).toBe(JSONRPC_ERRORS.invalid_params);
    expect(missing.error?.message).toContain('no-such-project');
    const badArgs = await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'search', arguments: {} } });
    expect(badArgs.error?.code).toBe(JSONRPC_ERRORS.invalid_params);
  });

  it('answers a parse error for a body that is not JSON and unauthorized without a token', async () => {
    const route = await loadRoute<{ POST: (request: Request) => Promise<Response> }>('@/app/api/mcp/route');
    const broken = await route.POST(
      new Request('http://localhost:3000/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
        body: '{not json',
      }),
    );
    expect(broken.status).toBe(200);
    expect(((await broken.json()) as RpcResponse).error?.code).toBe(JSONRPC_ERRORS.parse_error);
    const anonymous = await route.POST(
      new Request('http://localhost:3000/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'initialize' }),
      }),
    );
    expect(anonymous.status).toBe(200);
    expect(((await anonymous.json()) as RpcResponse).error?.code).toBe(JSONRPC_ERRORS.unauthorized);
  });

  it('rejects a token without the read:projects scope', async () => {
    const userRows = await harness.db.select().from(users);
    const userId = userRows[0]?.id ?? '';
    const weak = await createApiToken(harness.db, SECRET, { userId, name: 'weak', scopes: ['read'] });
    const response = await rpc({ jsonrpc: '2.0', id: 10, method: 'tools/list' }, weak.token);
    expect(response.error?.code).toBe(JSONRPC_ERRORS.unauthorized);
  });

  it('narrows every tool result with the token project allow-list', async () => {
    const tokenRows = await harness.db.select().from(apiTokens);
    const tokenRow = tokenRows[0];
    if (!tokenRow) throw new Error('expected a token row');
    await harness.db.update(apiTokens).set({ allowedProjectIdsJson: JSON.stringify(['proj-not-a-real-id']) }).where(eq(apiTokens.tokenHash, tokenRow.tokenHash));
    const call = await rpc({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'list_projects', arguments: {} } });
    expect(call.result?.structuredContent).toEqual([]);
    const search = await rpc({ jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'search', arguments: { query: 'a' } } });
    expect(search.result?.structuredContent).toEqual([]);
  });

  it('answers a notification with 202 and no body', async () => {
    const route = await loadRoute<{ POST: (request: Request) => Promise<Response> }>('@/app/api/mcp/route');
    const response = await route.POST(
      new Request('http://localhost:3000/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      }),
    );
    // JSON-RPC says a notification has no response: 202 with an empty body.
    expect(response.status).toBe(202);
    expect(await response.text()).toBe('');
  });
});

describe('AGT-11: the OpenAPI document cannot drift', () => {
  const root = process.cwd();

  it('renders a valid OpenAPI 3.1 document', () => {
    const document = buildOpenApiDocument() as {
      openapi: string;
      info: { title: string; version: string };
      paths: Record<string, Record<string, unknown>>;
      components: { schemas: Record<string, unknown>; securitySchemes: Record<string, unknown> };
    };
    expect(document.openapi).toBe(OPENAPI_VERSION);
    expect(document.openapi.startsWith('3.1')).toBe(true);
    expect(document.info.title.length).toBeGreaterThan(0);
    expect(Object.keys(document.paths).length).toBeGreaterThan(10);
    expect(document.components.schemas.Problem).toBeDefined();
    expect(document.components.securitySchemes.bearerAuth).toBeDefined();
    for (const [routePath, operations] of Object.entries(document.paths)) {
      expect(routePath.startsWith('/api/')).toBe(true);
      for (const [method, operation] of Object.entries(operations)) {
        expect(['get', 'post', 'patch', 'put', 'delete']).toContain(method);
        const typed = operation as { responses: Record<string, unknown>; operationId: string };
        expect(Object.keys(typed.responses).length).toBeGreaterThan(0);
        expect(typed.operationId.length).toBeGreaterThan(0);
      }
    }
  });

  it('documents only paths that exist on disk', () => {
    for (const spec of API_ROUTES) {
      expect(fs.existsSync(path.join(root, spec.file)), 'documented route is missing: ' + spec.file).toBe(true);
    }
  });

  it('documents every route file under src/app/api', () => {
    const onDisk = routeFilesUnderApi(path.join(root, 'src/app/api'));
    const documented = countDocumentedRoutes();
    const missing = onDisk.filter((file) => !documented.files.has(file));
    expect(missing).toEqual([]);
    expect(documented.paths.size).toBeGreaterThan(0);
  });

  it('serves the document from /api/openapi.json with a strong ETag', async () => {
    const route = await loadRoute<{ GET: (request: Request) => Promise<Response> }>('@/app/api/openapi.json/route');
    const first = await route.GET(new Request('http://localhost:3000/api/openapi.json'));
    expect(first.status).toBe(200);
    const etag = first.headers.get('etag');
    expect(etag).toBeTruthy();
    const document = (await first.json()) as { openapi: string };
    expect(document.openapi).toBe(OPENAPI_VERSION);
    const second = await route.GET(new Request('http://localhost:3000/api/openapi.json', { headers: { 'if-none-match': etag ?? '' } }));
    expect(second.status).toBe(304);
  });
});