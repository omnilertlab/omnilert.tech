import 'server-only';
import type { DbClient } from '@/lib/db';
import { listPublicProjects, getPublicProject, getPublicReleases } from '@/lib/content/projects';
import { buildSearchIndex, searchDocuments } from '@/lib/search';
import { getFeatureFlags } from '@/lib/services/settings';
import { z } from 'zod';

/**
 * Model Context Protocol server ([AGT-7], [AGT-9]).
 *
 * JSON-RPC 2.0 over one POST endpoint. Three layers, kept apart on purpose:
 * transport (the route), protocol (this module's envelope) and tools (the four
 * read tools). An unknown method answers `-32601`, malformed params `-32602`, and
 * a tool that fails returns a JSON-RPC error object with a 200 transport status -
 * never a 500, which a client would read as a network fault instead of a result.
 */

export const JSONRPC_VERSION = '2.0';
export const MCP_PROTOCOL_VERSION = '2025-06-18';
export const MCP_SERVER_NAME = 'atelier-foundry';
export const MCP_SERVER_VERSION = '1.0.0';

/** JSON-RPC 2.0 error codes, plus the two auth codes this server adds. */
export const JSONRPC_ERRORS = {
  parse_error: -32700,
  invalid_request: -32600,
  method_not_found: -32601,
  invalid_params: -32602,
  internal_error: -32603,
  unauthorized: -32001,
  forbidden: -32003,
} as const;

export type JsonRpcId = string | number | null;

export interface JsonRpcErrorBody {
  readonly code: number;
  readonly message: string;
  readonly data?: unknown;
}

export type JsonRpcResponse =
  | { readonly jsonrpc: '2.0'; readonly id: JsonRpcId; readonly result: unknown }
  | { readonly jsonrpc: '2.0'; readonly id: JsonRpcId; readonly error: JsonRpcErrorBody };

export interface JsonRpcRequest {
  readonly jsonrpc: string;
  readonly id?: JsonRpcId;
  readonly method: string;
  readonly params?: unknown;
}

/** Scope granted by the bearer token, plus its project allow-list ([AGT-9]). */
export interface McpAccess {
  readonly scopes: readonly string[];
  readonly allowedProjectIds: readonly string[] | null;
  readonly tokenLabel: string;
}

export interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly requiredScope: string;
}

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'list_projects',
    description: 'List published projects with slug, name, tagline and status.',
    requiredScope: 'read:projects',
    inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } }, additionalProperties: false },
  },
  {
    name: 'get_project',
    description: 'Read one project by slug, including summary, tags and links.',
    requiredScope: 'read:projects',
    inputSchema: { type: 'object', properties: { slug: { type: 'string', minLength: 1, maxLength: 120 } }, required: ['slug'], additionalProperties: false },
  },
  {
    name: 'search',
    description: 'Full-text search across public projects.',
    requiredScope: 'read:projects',
    inputSchema: { type: 'object', properties: { query: { type: 'string', minLength: 1, maxLength: 200 } }, required: ['query'], additionalProperties: false },
  },
  {
    name: 'get_changelog',
    description: 'Read the published changelog for one project.',
    requiredScope: 'read:projects',
    inputSchema: { type: 'object', properties: { slug: { type: 'string', minLength: 1, maxLength: 120 } }, required: ['slug'], additionalProperties: false },
  },
];

export const listProjectsArgs = z.object({ limit: z.number().int().min(1).max(100).default(25) }).strict();
export const slugArgs = z.object({ slug: z.string().min(1).max(120) }).strict();
export const searchArgs = z.object({ query: z.string().min(1).max(200) }).strict();

/** Tool discovery follows the same release flag as direct tool execution. */
export function availableMcpTools(flags: Readonly<Record<string, boolean>> = {}): readonly McpToolDefinition[] {
  return flags.releasesEnabled === false
    ? MCP_TOOLS.filter((tool) => tool.name !== 'get_changelog')
    : MCP_TOOLS;
}

function assertPublicSite(flags: Readonly<Record<string, boolean>>): void {
  if (flags.publicSiteEnabled === false) {
    throw new McpToolError(JSONRPC_ERRORS.forbidden, 'public site is disabled');
  }
}

export function rpcResult(id: JsonRpcId, result: unknown): JsonRpcResponse {
  return { jsonrpc: JSONRPC_VERSION, id, result };
}

export function rpcError(id: JsonRpcId, code: number, message: string, data?: unknown): JsonRpcResponse {
  return { jsonrpc: JSONRPC_VERSION, id, error: data === undefined ? { code, message } : { code, message, data } };
}

/** Capability document for `GET /api/mcp` discovery ([AGT-7]). */
export function mcpDiscovery(flags: Readonly<Record<string, boolean>> = {}) {
  return {
    server: { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
    protocolVersion: MCP_PROTOCOL_VERSION,
    transport: 'http-jsonrpc',
    tools: availableMcpTools(flags).map((tool) => ({ name: tool.name, description: tool.description, requiredScope: tool.requiredScope })),
    resources: [{ uri: 'foundry://projects', name: 'Published projects', mimeType: 'application/json' }],
  };
}

export class McpToolError extends Error {
  readonly code: number;

  constructor(code: number, message: string) {
    super(message);
    this.name = 'McpToolError';
    this.code = code;
  }
}

function requireScope(access: McpAccess, scope: string): void {
  if (!access.scopes.includes(scope)) throw new McpToolError(JSONRPC_ERRORS.forbidden, 'missing scope ' + scope);
}

function visibleProjects<T extends { id: string }>(projects: readonly T[], access: McpAccess): T[] {
  const allowed = access.allowedProjectIds;
  if (!allowed) return [...projects];
  return projects.filter((project) => allowed.includes(project.id));
}

export interface McpToolResult {
  readonly content: readonly { readonly type: 'text'; readonly text: string }[];
  readonly structuredContent: unknown;
  readonly isError: boolean;
}

/** Runs one tool call; errors are JSON-RPC errors, not thrown 500s. */
export async function callMcpTool(
  db: DbClient,
  access: McpAccess,
  name: string,
  args: unknown,
): Promise<McpToolResult> {
  const definition = MCP_TOOLS.find((tool) => tool.name === name);
  if (!definition) throw new McpToolError(JSONRPC_ERRORS.method_not_found, 'unknown tool: ' + name);
  const flags = await getFeatureFlags(db);
  assertPublicSite(flags);
  if (name === 'get_changelog' && flags.releasesEnabled === false) {
    throw new McpToolError(JSONRPC_ERRORS.forbidden, 'releases are disabled');
  }
  requireScope(access, definition.requiredScope);
  const reject = (message: string): never => {
    throw new McpToolError(JSONRPC_ERRORS.invalid_params, message);
  };
  switch (name) {
    case 'list_projects': {
      const parsed = listProjectsArgs.safeParse(args ?? {});
      if (!parsed.success) reject('limit must be an integer between 1 and 100');
      const limit = (parsed as z.ZodSafeParseSuccess<{ limit: number }>).data.limit;
      const projects = visibleProjects(await listPublicProjects({
        excludeDemo: true,
        docsEnabled: flags.docsEnabled !== false,
        releasesEnabled: flags.releasesEnabled !== false,
      }), access).slice(0, limit);
      const structured = projects.map((project) => ({
        id: project.id,
        slug: project.slug,
        name: project.name,
        tagline: project.tagline,
        status: String(project.status),
      }));
      return { content: [{ type: 'text', text: JSON.stringify(structured) }], structuredContent: structured, isError: false };
    }
    case 'get_project': {
      const parsed = slugArgs.safeParse(args ?? {});
      if (!parsed.success) reject('slug is required');
      const slug = (parsed as z.ZodSafeParseSuccess<{ slug: string }>).data.slug;
      const project = await getPublicProject(slug, {
        docsEnabled: flags.docsEnabled !== false,
        releasesEnabled: flags.releasesEnabled !== false,
      });
      if (!project || project.contentOrigin === 'demo') throw new McpToolError(JSONRPC_ERRORS.invalid_params, 'no public project with slug ' + slug);
      if (access.allowedProjectIds && !access.allowedProjectIds.includes(project.id)) {
        throw new McpToolError(JSONRPC_ERRORS.forbidden, 'token is not allowed to read this project');
      }
      const { latestRelease, releasesCount, docsCount, healthScore: _healthScore, healthGrade: _healthGrade, ...base } = project;
      const structured = {
        ...base,
        links: base.links.filter((link) => flags.docsEnabled !== false || link.kind !== 'docs'),
        ...(flags.releasesEnabled === false ? {} : { latestRelease, releasesCount }),
        ...(flags.docsEnabled === false ? {} : { docsCount }),
      };
      return { content: [{ type: 'text', text: JSON.stringify(structured) }], structuredContent: structured, isError: false };
    }
    case 'search': {
      const parsed = searchArgs.safeParse(args ?? {});
      if (!parsed.success) reject('query is required');
      const query = (parsed as z.ZodSafeParseSuccess<{ query: string }>).data.query;
      const index = await buildSearchIndex(Date.now(), { excludeDemo: true });
      const results = searchDocuments(index, query)
        .filter((document) => !access.allowedProjectIds || access.allowedProjectIds.includes(document.id))
        .slice(0, 25);
      return { content: [{ type: 'text', text: JSON.stringify(results) }], structuredContent: results, isError: false };
    }
    case 'get_changelog': {
      const parsed = slugArgs.safeParse(args ?? {});
      if (!parsed.success) reject('slug is required');
      const slug = (parsed as z.ZodSafeParseSuccess<{ slug: string }>).data.slug;
      const project = await getPublicProject(slug, { docsEnabled: false, releasesEnabled: false });
      if (!project || project.contentOrigin === 'demo') throw new McpToolError(JSONRPC_ERRORS.invalid_params, 'no public project with slug ' + slug);
      if (access.allowedProjectIds && !access.allowedProjectIds.includes(project.id)) {
        throw new McpToolError(JSONRPC_ERRORS.forbidden, 'token is not allowed to read this project');
      }
      const releases = await getPublicReleases(project.id);
      const structured = {
        project: { id: project.id, slug: project.slug, name: project.name },
        entries: releases.map((release) => ({
          version: release.version,
          title: release.title,
          releasedAt: release.releasedAt.toISOString(),
          added: release.added,
          changed: release.changed,
          fixed: release.fixed,
          breaking: release.breaking,
        })),
      };
      return { content: [{ type: 'text', text: JSON.stringify(structured) }], structuredContent: structured, isError: false };
    }
    default:
      throw new McpToolError(JSONRPC_ERRORS.method_not_found, 'unknown tool: ' + name);
  }
}

/** Handles one JSON-RPC envelope. Returns null for a notification (no id). */
export async function handleJsonRpc(db: DbClient, access: McpAccess, request: JsonRpcRequest): Promise<JsonRpcResponse | null> {
  const id = request.id ?? null;
  const isNotification = request.id === undefined;
  const respond = (response: JsonRpcResponse): JsonRpcResponse | null => (isNotification ? null : response);
  switch (request.method) {
    case 'initialize':
      return respond(rpcResult(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        serverInfo: { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
        capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false } },
      }));
    case 'tools/list': {
      const flags = await getFeatureFlags(db);
      if (flags.publicSiteEnabled === false) {
        return respond(rpcError(id, JSONRPC_ERRORS.forbidden, 'public site is disabled'));
      }
      return respond(rpcResult(id, { tools: availableMcpTools(flags).map((tool) => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema })) }));
    }
    case 'tools/call': {
      const params = request.params;
      if (typeof params !== 'object' || params === null || typeof (params as { name?: unknown }).name !== 'string') {
        return respond(rpcError(id, JSONRPC_ERRORS.invalid_params, 'params.name is required'));
      }
      const { name, arguments: args } = params as { name: string; arguments?: unknown };
      try {
        const result = await callMcpTool(db, access, name, args);
        return respond(rpcResult(id, result));
      } catch (error) {
        if (error instanceof McpToolError) return respond(rpcError(id, error.code, error.message));
        const message = error instanceof Error ? error.message : String(error);
        return respond(rpcError(id, JSONRPC_ERRORS.internal_error, message));
      }
    }
    case 'resources/list': {
      const flags = await getFeatureFlags(db);
      if (flags.publicSiteEnabled === false) {
        return respond(rpcError(id, JSONRPC_ERRORS.forbidden, 'public site is disabled'));
      }
      return respond(rpcResult(id, { resources: [{ uri: 'foundry://projects', name: 'Published projects', mimeType: 'application/json' }] }));
    }
    case 'resources/read': {
      const params = request.params;
      const uri = typeof params === 'object' && params !== null ? String((params as { uri?: unknown }).uri ?? '') : '';
      if (uri !== 'foundry://projects') return respond(rpcError(id, JSONRPC_ERRORS.invalid_params, 'unknown resource: ' + uri));
      const flags = await getFeatureFlags(db);
      if (flags.publicSiteEnabled === false) {
        return respond(rpcError(id, JSONRPC_ERRORS.forbidden, 'public site is disabled'));
      }
      try {
        requireScope(access, 'read:projects');
        const projects = visibleProjects(await listPublicProjects({
          excludeDemo: true,
          docsEnabled: false,
          releasesEnabled: false,
        }), access);
        return respond(rpcResult(id, {
          contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(projects.map((project) => ({ id: project.id, slug: project.slug, name: project.name }))) }],
        }));
      } catch (error) {
        if (error instanceof McpToolError) return respond(rpcError(id, error.code, error.message));
        throw error;
      }
    }
    case 'ping':
      return respond(rpcResult(id, {}));
    default:
      return respond(rpcError(id, JSONRPC_ERRORS.method_not_found, 'method not found: ' + request.method));
  }
}

/** Validates the transport envelope before protocol handling ([SEC-12]). */
export function parseJsonRpcBody(body: unknown): JsonRpcRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new McpToolError(JSONRPC_ERRORS.invalid_request, 'body must be a single JSON-RPC request object');
  }
  const record = body as Record<string, unknown>;
  if (record.jsonrpc !== JSONRPC_VERSION) throw new McpToolError(JSONRPC_ERRORS.invalid_request, 'jsonrpc must be "2.0"');
  if (typeof record.method !== 'string' || record.method.length === 0) {
    throw new McpToolError(JSONRPC_ERRORS.invalid_request, 'method is required');
  }
  const id = record.id;
  if (id !== undefined && id !== null && typeof id !== 'string' && typeof id !== 'number') {
    throw new McpToolError(JSONRPC_ERRORS.invalid_request, 'id must be a string, number or null');
  }
  return {
    jsonrpc: JSONRPC_VERSION,
    method: record.method,
    ...(record.id === undefined ? {} : { id: record.id as JsonRpcId }),
    ...(record.params === undefined ? {} : { params: record.params }),
  };
}