import 'server-only';
import { eq } from 'drizzle-orm';
import { apiOk, problem } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { parseJsonColumn } from '@/lib/db/json';
import { apiTokens } from '@/lib/db/schema';
import { guardPublicMachineRoute } from '@/lib/content/agent-surfaces';
import { getFeatureFlags } from '@/lib/services/settings';
import { requireAuth } from '@/lib/auth/current';
import {
  handleJsonRpc,
  JSONRPC_ERRORS,
  mcpDiscovery,
  McpToolError,
  parseJsonRpcBody,
  rpcError,
  type McpAccess,
} from '@/lib/mcp';

/**
 * MCP over HTTP ([AGT-7], [AGT-9]).
 *
 * `POST` speaks JSON-RPC 2.0 with a bearer token (scope `read:projects`), `GET` is
 * the public discovery document. A malformed envelope answers `-32600`/`-32700`
 * with a 200 transport status, because the protocol layer - not HTTP - reports
 * protocol errors. The token's project allow-list narrows every tool result.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 256 * 1024;

async function accessFor(request: Request): Promise<McpAccess> {
  const actor = await requireAuth({ mode: 'api', request, scope: 'read:projects' });
  let allowedProjectIds: readonly string[] | null = null;
  if (actor.token) {
    const rows = await getDb()
      .db.select({ allowedProjectIdsJson: apiTokens.allowedProjectIdsJson })
      .from(apiTokens)
      .where(eq(apiTokens.id, actor.token.tokenId))
      .limit(1);
    // Reads through the registry, so a corrupt value degrades to "no allow-list" ([DB-3]).
    const list = parseJsonColumn<string[]>('allowed_project_ids_json', rows[0]?.allowedProjectIdsJson);
    allowedProjectIds = list.length > 0 ? list : null;
  }
  return { scopes: actor.scopes, allowedProjectIds, tokenLabel: actor.label };
}

export const GET = route(
  async ({ requestId }) => {
    const unavailable = await guardPublicMachineRoute();
    if (unavailable) return unavailable;
    const flags = await getFeatureFlags(getDb().db);
    return apiOk({ ...mcpDiscovery(flags) }, { requestId, headers: { 'Access-Control-Allow-Origin': '*' } });
  },
  { methods: ['GET'], skipBootstrap: true },
);

export const POST = route(
  async ({ request }) => {
    const contentLength = Number(request.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return problem(413, 'payload_too_large', 'JSON-RPC body is too large');
    }
    let access: McpAccess;
    try {
      access = await accessFor(request);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unauthenticated';
      return new Response(JSON.stringify(rpcError(null, JSONRPC_ERRORS.unauthorized, message)), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    let envelope: unknown;
    try {
      envelope = JSON.parse(await request.text());
    } catch {
      return new Response(JSON.stringify(rpcError(null, JSONRPC_ERRORS.parse_error, 'Body is not valid JSON')), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    let parsed;
    try {
      parsed = parseJsonRpcBody(envelope);
    } catch (error) {
      const rpc = error instanceof McpToolError ? error : new McpToolError(JSONRPC_ERRORS.invalid_request, 'invalid request');
      return new Response(JSON.stringify(rpcError(null, rpc.code, rpc.message)), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const response = await handleJsonRpc(getDb().db, access, parsed);
    if (response === null) return new Response(null, { status: 202 });
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  },
  { methods: ['POST'] },
);