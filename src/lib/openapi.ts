import 'server-only';

/**
 * OpenAPI 3.1 description of every route this platform ships ([AGT-11]).
 *
 * The registry below is the single source of truth: `/api/openapi.json` serves what
 * {@link buildOpenApiDocument} renders, and `tests/integration/mcp-and-openapi`
 * asserts that every documented path exists on disk and that every route file on
 * disk is documented. Adding a route without describing it therefore fails a test
 * instead of leaving the contract quietly stale.
 */

export const OPENAPI_VERSION = '3.1.0';
export const API_VERSION = '1.0.0';
export const PROBLEM_SCHEMA_REF = '#/components/schemas/Problem';

export type HttpMethod = 'get' | 'post' | 'patch' | 'put' | 'delete';
export type RouteAuth = 'public' | 'admin' | 'bearer';

export interface RouteSpec {
  /** OpenAPI path, with {param} segments. */
  readonly path: string;
  readonly method: HttpMethod;
  /** Route file on disk, relative to the repository root. */
  readonly file: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly auth: RouteAuth;
  readonly scope?: string;
  /** Path parameters in order. */
  readonly params?: readonly string[];
  readonly requestSchema?: string;
  readonly successStatus?: number;
  readonly successDescription?: string;
  /** Additional failure statuses beyond the shared ones. */
  readonly failures?: readonly number[];
}

export const API_ROUTES: readonly RouteSpec[] = [
  // --- health, discovery and public data ---
  { path: '/api/health', method: 'get', file: 'src/app/api/health/route.ts', summary: 'Build and database health', tags: ['ops'], auth: 'public', successDescription: 'Status report; 503 when the database cannot answer' },
  { path: '/api/pulse', method: 'get', file: 'src/app/api/pulse/route.ts', summary: 'Anonymised platform counters', tags: ['analytics'], auth: 'public' },
  { path: '/api/search-index', method: 'get', file: 'src/app/api/search-index/route.ts', summary: 'Search document index', tags: ['search'], auth: 'public' },
  { path: '/api/telemetry', method: 'post', file: 'src/app/api/telemetry/route.ts', summary: 'Cookieless pageview counter', tags: ['analytics'], auth: 'public', requestSchema: 'TelemetryInput', successStatus: 204, successDescription: 'Counted' },
  { path: '/api/media/{key}', method: 'get', file: 'src/app/api/media/[...key]/route.ts', summary: 'Serve a stored media asset', tags: ['media'], auth: 'public', params: ['key'], failures: [304, 400, 404, 416] },
  { path: '/api/projects/{slug}/logo', method: 'get', file: 'src/app/api/projects/[slug]/logo/route.ts', summary: 'Serve a public project logo', tags: ['media'], auth: 'public', params: ['slug'], failures: [304, 404, 416] },
  { path: '/api/openapi.json', method: 'get', file: 'src/app/api/openapi.json/route.ts', summary: 'This document', tags: ['ops'], auth: 'public' },

  // --- waitlist and data rights ---
  { path: '/api/waitlist', method: 'post', file: 'src/app/api/waitlist/route.ts', summary: 'Join the waitlist (double opt-in)', tags: ['privacy'], auth: 'public', requestSchema: 'WaitlistInput', successStatus: 202, failures: [429] },
  { path: '/api/mcp-pilot-lead', method: 'post', file: 'src/app/api/mcp-pilot-lead/route.ts', summary: 'Submit an MCP pilot lead request', tags: ['agents'], auth: 'public', successStatus: 201, failures: [400, 422, 429, 502] },
  { path: '/api/waitlist', method: 'get', file: 'src/app/api/waitlist/route.ts', summary: 'Confirm a waitlist signup', tags: ['privacy'], auth: 'public', failures: [422] },
  { path: '/api/waitlist/data', method: 'post', file: 'src/app/api/waitlist/data/route.ts', summary: 'Request an export or erasure', tags: ['privacy'], auth: 'public', requestSchema: 'DataRequestInput', successStatus: 202, failures: [429] },
  { path: '/api/waitlist/data', method: 'get', file: 'src/app/api/waitlist/data/route.ts', summary: 'Download a data export', tags: ['privacy'], auth: 'public', failures: [404] },
  { path: '/api/waitlist/data', method: 'delete', file: 'src/app/api/waitlist/data/route.ts', summary: 'Erase waitlist data', tags: ['privacy'], auth: 'public', failures: [404, 409] },

  // --- agent surface ---
  { path: '/api/mcp', method: 'get', file: 'src/app/api/mcp/route.ts', summary: 'MCP discovery document', tags: ['agents'], auth: 'public' },
  { path: '/api/mcp', method: 'post', file: 'src/app/api/mcp/route.ts', summary: 'MCP JSON-RPC endpoint', tags: ['agents'], auth: 'bearer', scope: 'read:projects', requestSchema: 'JsonRpcRequest' },

  // --- webhooks ---
  { path: '/api/webhooks/github', method: 'post', file: 'src/app/api/webhooks/github/route.ts', summary: 'GitHub push, release and repository hooks', tags: ['webhooks'], auth: 'public', successStatus: 202, failures: [200, 400, 401, 413, 503] },
  { path: '/api/webhooks/deploy', method: 'post', file: 'src/app/api/webhooks/deploy/route.ts', summary: 'Signed deploy hook', tags: ['webhooks'], auth: 'public', successStatus: 202, failures: [200, 400, 401, 413, 503] },

  // --- authentication ---
  { path: '/api/auth/login', method: 'post', file: 'src/app/api/auth/login/route.ts', summary: 'Password (and TOTP) sign-in', tags: ['auth'], auth: 'public', failures: [400, 401, 403, 429] },
  { path: '/api/auth/totp', method: 'post', file: 'src/app/api/auth/totp/route.ts', summary: 'Second factor for a pending sign-in', tags: ['auth'], auth: 'public', failures: [400, 401, 403, 429] },
  { path: '/api/auth/magic-link', method: 'post', file: 'src/app/api/auth/magic-link/route.ts', summary: 'Request or consume a magic link', tags: ['auth'], auth: 'public', successStatus: 202, failures: [400, 401, 403] },
  { path: '/api/auth/session', method: 'get', file: 'src/app/api/auth/session/route.ts', summary: 'Current identity and CSRF token', tags: ['auth'], auth: 'public', failures: [401] },
  { path: '/api/auth/logout', method: 'post', file: 'src/app/api/auth/logout/route.ts', summary: 'End the current session', tags: ['auth'], auth: 'public', failures: [403] },
  { path: '/api/auth/dev-login', method: 'post', file: 'src/app/api/auth/dev-login/route.ts', summary: 'Development quick sign-in (never in production)', tags: ['auth'], auth: 'public', failures: [403, 404] },

  // --- admin API ---
  { path: '/api/v1/admin/settings', method: 'get', file: 'src/app/api/v1/admin/settings/route.ts', summary: 'Read studio settings', tags: ['admin'], auth: 'admin', scope: 'settings.write' },
  { path: '/api/v1/admin/settings', method: 'patch', file: 'src/app/api/v1/admin/settings/route.ts', summary: 'Update studio settings', tags: ['admin'], auth: 'admin', scope: 'settings.write', requestSchema: 'SettingsPatch' },
  { path: '/api/v1/admin/projects', method: 'get', file: 'src/app/api/v1/admin/projects/route.ts', summary: 'List projects including drafts', tags: ['admin'], auth: 'admin', scope: 'project.read' },
  { path: '/api/v1/admin/projects', method: 'post', file: 'src/app/api/v1/admin/projects/route.ts', summary: 'Create a project', tags: ['admin'], auth: 'admin', scope: 'project.write', requestSchema: 'ProjectCreate', successStatus: 201 },
  { path: '/api/v1/admin/projects/{id}', method: 'get', file: 'src/app/api/v1/admin/projects/[id]/route.ts', summary: 'Read one project', tags: ['admin'], auth: 'admin', scope: 'project.read', params: ['id'], failures: [404] },
  { path: '/api/v1/admin/projects/{id}', method: 'patch', file: 'src/app/api/v1/admin/projects/[id]/route.ts', summary: 'Update one project', tags: ['admin'], auth: 'admin', scope: 'project.write', params: ['id'], requestSchema: 'ProjectPatch', failures: [404, 409] },
  { path: '/api/v1/admin/projects/{id}', method: 'delete', file: 'src/app/api/v1/admin/projects/[id]/route.ts', summary: 'Archive one project', tags: ['admin'], auth: 'admin', scope: 'project.delete', params: ['id'], failures: [404] },
  { path: '/api/v1/admin/proposals', method: 'get', file: 'src/app/api/v1/admin/proposals/route.ts', summary: 'List pending proposals', tags: ['admin'], auth: 'admin', scope: 'proposal.review' },
  { path: '/api/v1/admin/proposals/{id}/approve', method: 'post', file: 'src/app/api/v1/admin/proposals/[id]/approve/route.ts', summary: 'Approve a proposal', tags: ['admin'], auth: 'admin', scope: 'proposals/review', params: ['id'], failures: [403, 404, 409] },
  { path: '/api/v1/admin/proposals/{id}/reject', method: 'post', file: 'src/app/api/v1/admin/proposals/[id]/reject/route.ts', summary: 'Reject a proposal', tags: ['admin'], auth: 'admin', scope: 'proposals/review', params: ['id'], failures: [403, 404, 409] },
  { path: '/api/v1/admin/ai/copilot', method: 'post', file: 'src/app/api/v1/admin/ai/copilot/route.ts', summary: 'Run a copilot job', tags: ['admin', 'ai'], auth: 'admin', scope: 'trigger:ai', requestSchema: 'CopilotRequest', failures: [422, 429, 502] },
  { path: '/api/v1/admin/github/sync', method: 'post', file: 'src/app/api/v1/admin/github/sync/route.ts', summary: 'Sync one project from GitHub', tags: ['admin'], auth: 'admin', scope: 'trigger:sync', requestSchema: 'SyncRequest', failures: [409, 502] },
  { path: '/api/v1/admin/webhooks', method: 'get', file: 'src/app/api/v1/admin/webhooks/route.ts', summary: 'List outbound webhooks', tags: ['admin'], auth: 'admin', scope: 'settings.write' },
  { path: '/api/v1/admin/webhooks', method: 'post', file: 'src/app/api/v1/admin/webhooks/route.ts', summary: 'Create or update an outbound webhook', tags: ['admin'], auth: 'admin', scope: 'settings.write', requestSchema: 'WebhookUpsert' },
];

const PROBLEM_RESPONSES: Readonly<Record<number, string>> = {
  400: 'Malformed request',
  401: 'Not authenticated or signature invalid',
  403: 'Authenticated but not allowed',
  404: 'Not found',
  405: 'Method not allowed',
  409: 'Conflict with the current state',
  413: 'Body too large',
  422: 'Validation failed',
  429: 'Rate limited or budget exhausted',
  500: 'Unexpected server error',
  502: 'Upstream failure',
  503: 'Feature not configured',
};

function problemContent(description: string): Record<string, unknown> {
  return { description, content: { 'application/problem+json': { schema: { $ref: PROBLEM_SCHEMA_REF } } } };
}

function operationId(spec: RouteSpec): string {
  const slug = spec.path
    .replace(/^\/api\//, '')
    .replace(/\{([^}]+)\}/g, 'by-$1')
    .replace(/\//g, '-');
  return spec.method + '-' + slug;
}

function parametersOf(spec: RouteSpec): unknown[] {
  return (spec.params ?? []).map((name) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string' },
  }));
}

function responsesOf(spec: RouteSpec): Record<string, unknown> {
  const success = spec.successStatus ?? (spec.method === 'post' ? 200 : 200);
  const responses: Record<string, unknown> = {
    [String(success)]: { description: spec.successDescription ?? 'Success' },
  };
  const shared = new Set<number>([400, 401, 403, 405, 422, 500]);
  if (spec.auth === 'admin' || spec.auth === 'bearer') shared.add(403);
  for (const status of [...shared, ...(spec.failures ?? [])].sort((a, b) => a - b)) {
    if (status === success) continue;
    const description = PROBLEM_RESPONSES[status] ?? 'Error';
    responses[String(status)] = problemContent(description);
  }
  return responses;
}

/** Renders the OpenAPI 3.1 document. Deterministic: same registry, same bytes. */
export function buildOpenApiDocument(options: { baseUrl?: string; title?: string } = {}): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const spec of API_ROUTES) {
    const pathItem = paths[spec.path] ?? {};
    pathItem[spec.method] = {
      operationId: operationId(spec),
      summary: spec.summary,
      tags: [...spec.tags],
      ...(spec.params ? { parameters: parametersOf(spec) } : {}),
      ...(spec.requestSchema
        ? { requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/' + spec.requestSchema } } } } }
        : {}),
      responses: responsesOf(spec),
      ...(spec.auth === 'admin'
        ? { security: [{ bearerAuth: [] }, { cookieAuth: [] }] }
        : spec.auth === 'bearer'
          ? { security: [{ bearerAuth: [] }] }
          : {}),
    };
    paths[spec.path] = pathItem;
  }
  return {
    openapi: OPENAPI_VERSION,
    info: {
      // The studio name comes from site_settings; this builder stays pure.
      title: options.title ?? 'Studio API',
      version: API_VERSION,
      description:
        'Public site data, the agent surface (MCP), signed webhooks, privacy endpoints and the admin API. Errors use the problem+json envelope.',
    },
    servers: [{ url: options.baseUrl ?? 'http://localhost:3000', description: 'This deployment' }],
    tags: [
      { name: 'ops', description: 'Health and discovery' },
      { name: 'analytics', description: 'Anonymised counters' },
      { name: 'search', description: 'Search index' },
      { name: 'media', description: 'Stored assets' },
      { name: 'privacy', description: 'Waitlist and data rights' },
      { name: 'agents', description: 'Model Context Protocol' },
      { name: 'webhooks', description: 'Inbound hooks' },
      { name: 'auth', description: 'Sessions and tokens' },
      { name: 'admin', description: 'Administration' },
      { name: 'ai', description: 'Copilot jobs' },
    ],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', description: 'API token scoped per the token list' },
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'foundry_session' },
      },
      schemas: {
        Problem: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message', 'requestId'],
              properties: {
                code: { type: 'string', description: 'Stable machine code' },
                message: { type: 'string' },
                details: { type: 'object', additionalProperties: true },
                requestId: { type: 'string' },
              },
            },
          },
        },
        WaitlistInput: {
          type: 'object',
          required: ['email', 'consent'],
          additionalProperties: false,
          properties: {
            email: { type: 'string', format: 'email', maxLength: 254 },
            consent: { type: 'boolean', const: true },
            projectId: { type: 'string', maxLength: 64 },
            source: { type: 'string', enum: ['web', 'api', 'import'] },
          },
        },
        DataRequestInput: {
          type: 'object',
          required: ['email'],
          properties: {
            email: { type: 'string', format: 'email' },
            action: { type: 'string', enum: ['export', 'erase'], default: 'export' },
          },
        },
        TelemetryInput: {
          type: 'object',
          required: ['path'],
          properties: {
            path: { type: 'string', pattern: '^/', maxLength: 200 },
            projectId: { type: 'string', maxLength: 64 },
          },
        },
        JsonRpcRequest: {
          type: 'object',
          required: ['jsonrpc', 'method'],
          properties: {
            jsonrpc: { type: 'string', const: '2.0' },
            id: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }] },
            method: { type: 'string' },
            params: { type: 'object', additionalProperties: true },
          },
        },
        SettingsPatch: {
          type: 'object',
          additionalProperties: false,
          properties: {
            studioName: { type: 'string', maxLength: 120 },
            tagline: { type: 'string', maxLength: 200 },
            supportEmail: { type: 'string', format: 'email' },
            accentHex: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
            aiDailyBudgetUsd: { type: 'number', minimum: 0, maximum: 100 },
          },
        },
        ProjectCreate: {
          type: 'object',
          required: ['name', 'slug', 'tagline', 'summary'],
          properties: {
            name: { type: 'string', maxLength: 120 },
            slug: { type: 'string', pattern: '^[a-z0-9-]{2,80}$' },
            tagline: { type: 'string', maxLength: 200 },
            summary: { type: 'string', maxLength: 2000 },
            status: { type: 'string', enum: ['draft', 'published', 'archived'] },
          },
        },
        ProjectPatch: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', maxLength: 120 },
            tagline: { type: 'string', maxLength: 200 },
            summary: { type: 'string', maxLength: 2000 },
            status: { type: 'string', enum: ['draft', 'published', 'archived'] },
            featured: { type: 'boolean' },
          },
        },
        CopilotRequest: {
          type: 'object',
          required: ['job', 'input'],
          properties: {
            job: { type: 'string', enum: ['project_update', 'changelog_entry', 'tag_suggestions', 'summary_rewrite'] },
            input: { type: 'object', additionalProperties: true },
            projectId: { type: 'string', maxLength: 64 },
          },
        },
        SyncRequest: {
          type: 'object',
          required: ['projectId'],
          properties: { projectId: { type: 'string', maxLength: 64 } },
        },
        WebhookUpsert: {
          type: 'object',
          required: ['name', 'url', 'events'],
          properties: {
            id: { type: 'string', maxLength: 64 },
            name: { type: 'string', maxLength: 120 },
            url: { type: 'string', format: 'uri' },
            events: { type: 'array', items: { type: 'string' }, minItems: 1 },
            secret: { type: 'string', minLength: 16 },
          },
        },
      },
    },
  };
}
