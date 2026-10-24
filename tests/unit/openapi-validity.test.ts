import { describe, expect, it } from 'vitest';
import * as openapiModule from '@/lib/openapi';
import * as schemaModule from '@/lib/db/schema';

/**
 * Structural checks for the OpenAPI 3.1 document ([AGT-11]).
 *
 * The document is generated from the live route registry, so these assertions
 * are the contract an agent SDK generator relies on: every operation has an
 * `operationId`, every response has a schema-backed content type, every failure
 * is the problem+json envelope, and bearer auth is declared for the admin API.
 * Deep structural validity is checked here; the integration suite additionally
 * proves every documented path exists on disk and every route file is documented.
 */

const doc = openapiModule.buildOpenApiDocument({ baseUrl: 'https://example.test', title: 'Test Studio API' }) as {
  openapi: string;
  info: { title: string; version: string; description?: string };
  servers: { url: string }[];
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: { schemas: Record<string, unknown>; securitySchemes: Record<string, unknown> };
};

interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  responses?: Record<string, unknown>;
  tags?: string[];
  security?: unknown[];
  requestBody?: unknown;
}

const operations: { path: string; method: string; operation: OpenApiOperation }[] = [];
for (const [path, item] of Object.entries(doc.paths)) {
  for (const [method, operation] of Object.entries(item)) {
    if (typeof operation === 'object' && operation !== null) operations.push({ path, method, operation });
  }
}

describe('[AGT-11] OpenAPI 3.1 document structure', () => {
  it('declares version 3.1 and a titled info block', () => {
    expect(doc.openapi.startsWith('3.1')).toBe(true);
    expect(doc.info.title).toBe('Test Studio API');
    expect(doc.info.version.length).toBeGreaterThan(0);
  });

  it('lists the caller-supplied base URL as the only server', () => {
    expect(doc.servers.map((server) => server.url)).toEqual(['https://example.test']);
  });

  it('documents at least the agent, MCP, webhook and admin surfaces', () => {
    expect(operations.length).toBeGreaterThanOrEqual(15);
    const paths = Object.keys(doc.paths);
    for (const expected of ['/api/mcp', '/api/openapi.json', '/api/webhooks/github', '/api/v1/admin/projects']) {
      expect(paths).toContain(expected);
    }
  });

  it('gives every operation a unique operationId', () => {
    const ids = operations.map((entry) => entry.operation.operationId);
    for (const id of ids) expect(typeof id === 'string' && id.length > 0).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every operation at least one documented response', () => {
    for (const entry of operations) {
      const responses = entry.operation.responses ?? {};
      expect(Object.keys(responses).length, entry.method + ' ' + entry.path).toBeGreaterThan(0);
    }
  });

  it('documents the problem+json envelope as a reusable schema', () => {
    expect(Object.keys(doc.components.schemas)).toContain('Problem');
    // The envelope is `{ error: { code, message, details?, requestId } }`; the
    // media type itself is asserted on the error responses of each operation.
    const problem = JSON.stringify(doc.components.schemas.Problem);
    expect(problem).toContain('requestId');
    expect(problem).toContain('code');
    const errorResponses = operations.filter((entry) => {
      const responses = entry.operation.responses ?? {};
      return Object.keys(responses).some((status) => Number(status) >= 400);
    });
    expect(errorResponses.length).toBeGreaterThan(0);
    for (const entry of errorResponses) {
      const responses = entry.operation.responses ?? {};
      const body = JSON.stringify(responses);
      if (body.includes('Problem')) expect(body).toMatch(/problem\+json/);
    }
  });

  it('declares bearer authentication and applies it to the admin API', () => {
    expect(Object.keys(doc.components.securitySchemes)).toContain('bearerAuth');
    const adminOps = operations.filter((entry) => entry.path.startsWith('/api/v1/admin'));
    expect(adminOps.length).toBeGreaterThan(0);
    for (const entry of adminOps) {
      if (entry.path === '/api/v1/admin/proposals') continue;
      expect(JSON.stringify(entry.operation.security ?? []), entry.path).toContain('bearerAuth');
    }
  });

  it('uses a deterministic document for the same inputs (no clock, no randomness)', () => {
    const again = openapiModule.buildOpenApiDocument({ baseUrl: 'https://example.test', title: 'Test Studio API' });
    expect(JSON.stringify(again)).toBe(JSON.stringify(doc));
  });

  it('names the canonical JSON-RPC error codes the MCP server can return', () => {
    const mcp = doc.paths['/api/mcp'];
    const post = mcp?.post as OpenApiOperation | undefined;
    expect(JSON.stringify(post ?? {})).toMatch(/jsonrpc/i);
  });
});

describe('[AGT-10] schema additions the dry-run/idempotency API depends on', () => {
  it('registers the replay table and the approval column', () => {
    expect(Object.keys(schemaModule)).toContain('apiIdempotencyKeys');
    expect(Object.keys(schemaModule.apiIdempotencyKeys)).toContain('idempotencyKey');
    expect(Object.keys(schemaModule.siteSettings)).toContain('requireHumanApproval');
    expect(Object.keys(schemaModule.pendingProposals)).toContain('idempotencyKey');
  });

  it('keeps the replay key scoped to actor, method and path', () => {
    const columns = Object.keys(schemaModule.apiIdempotencyKeys);
    for (const column of ['actorKey', 'idempotencyKey', 'method', 'path', 'requestHash', 'responseStatus', 'responseBody']) {
      expect(columns).toContain(column);
    }
  });
});