import 'server-only';
import { problem } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { createServiceContext } from '@/lib/services/context';
import { projects } from '@/lib/db/schema';
import { repoSlugFor, syncProjectFromGithub } from '@/lib/github/sync';
import { createGithubClient } from '@/lib/github/client';
import {
  GITHUB_DELIVERY_HEADER,
  GITHUB_EVENT_HEADER,
  GITHUB_SIGNATURE_HEADER,
  requireDeliveryId,
  requireGithubSignature,
  WebhookVerificationError,
} from '@/lib/github/verify';
import { recordInboundDelivery } from '@/lib/webhooks/ledger';

/**
 * POST /api/webhooks/github ([WHK-1]).
 *
 * Order matters and is the whole security story:
 *   1. no configured secret  -> 503 (refuse to run an unverifiable hook),
 *   2. bad or missing HMAC    -> 401, and nothing in the database is touched,
 *   3. a delivery id already in the ledger -> 200 `duplicate`, no second sync,
 *   4. otherwise the handler syncs the matching project and answers 202.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GitHub caps payloads at 25 MB; refuse anything absurdly larger. */
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const HANDLED_EVENTS = new Set(['push', 'release', 'repository']);

export const POST = route(
  async ({ request, requestId }) => {
    const config = getConfig();
    const secret = config.raw.GITHUB_WEBHOOK_SECRET;
    if (!secret) return problem(503, 'webhook_not_configured', 'GITHUB_WEBHOOK_SECRET is not set', { requestId });
    const body = await request.text();
    if (body.length > MAX_BODY_BYTES) return problem(413, 'payload_too_large', 'Webhook body is too large', { requestId });
    try {
      requireGithubSignature({ secret, body, signature: request.headers.get(GITHUB_SIGNATURE_HEADER) });
    } catch (error) {
      if (error instanceof WebhookVerificationError) {
        return problem(401, error.code, 'GitHub signature could not be verified', { requestId });
      }
      throw error;
    }
    let deliveryId: string;
    try {
      deliveryId = requireDeliveryId(request.headers.get(GITHUB_DELIVERY_HEADER));
    } catch {
      return problem(400, 'missing_delivery', 'X-GitHub-Delivery is required', { requestId });
    }
    const event = (request.headers.get(GITHUB_EVENT_HEADER) ?? 'unknown').toLowerCase();
    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      return problem(400, 'invalid_json', 'Webhook body is not valid JSON', { requestId });
    }
    const db = getDb().db;
    const now = Date.now();
    const recorded = await recordInboundDelivery(db, {
      kind: 'github',
      deliveryId,
      event,
      payload,
      headers: { [GITHUB_EVENT_HEADER]: event },
      now,
    });
    if (recorded.duplicate) {
      // Replay: the first delivery already did the work.
      return new Response(JSON.stringify({ ok: true, duplicate: true, deliveryId }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    if (!HANDLED_EVENTS.has(event)) {
      return new Response(JSON.stringify({ ok: true, ignored: true, event }), {
        status: 202,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const record = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
    const repository = typeof record.repository === 'object' && record.repository !== null ? (record.repository as Record<string, unknown>) : {};
    const fullName = typeof repository.full_name === 'string' ? repository.full_name : null;
    const rows = await db.select({ id: projects.id, slug: projects.slug, githubRepo: projects.githubRepo, linksJson: projects.linksJson }).from(projects);
    const match = fullName === null ? undefined : rows.find((row) => row.githubRepo === fullName || repoSlugFor(row) === fullName);
    if (!match) {
      return new Response(JSON.stringify({ ok: true, unmatched: fullName ?? 'unknown', deliveryId }), {
        status: 202,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const context = createServiceContext(db, {
      actor: { type: 'system', id: null, label: 'github-webhook:' + deliveryId },
    });
    const client = createGithubClient({ token: config.raw.GITHUB_TOKEN ?? undefined, now: () => now });
    const result = await syncProjectFromGithub(context, { projectId: match.id, client, token: config.raw.GITHUB_TOKEN ?? undefined });
    return new Response(
      JSON.stringify({ ok: true, deliveryId, projectId: match.id, repo: result.repo, updated: result.updated, locked: result.locked }),
      { status: 202, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  },
  { methods: ['POST'], skipBootstrap: false },
);
