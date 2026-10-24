import 'server-only';
import { problem } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { assertFreshTimestamp, WebhookVerificationError } from '@/lib/github/verify';
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifyPayload } from '@/lib/security/webhook-sig';
import { recordInboundDelivery } from '@/lib/webhooks/ledger';
import { processDueDeliveries } from '@/lib/webhooks/outbound';
import { createServiceContext } from '@/lib/services/context';
import { runScheduledPublishing } from '@/lib/publishing';

/**
 * POST /api/webhooks/deploy ([WHK-2]).
 *
 * HMAC over `timestamp.body` with a replay window, plus the `X-Foundry-Delivery`
 * id as the ledger key. A valid hook means "the deploy finished": scheduled
 * publishing runs and any due outbound deliveries are retried. Invalid hooks are
 * 401 and change nothing.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 512 * 1024;
const DELIVERY_HEADER = 'x-foundry-delivery';

export const POST = route(
  async ({ request, requestId }) => {
    const config = getConfig();
    const secret = config.raw.DEPLOY_WEBHOOK_SECRET;
    if (!secret) return problem(503, 'webhook_not_configured', 'DEPLOY_WEBHOOK_SECRET is not set', { requestId });
    const body = await request.text();
    if (body.length > MAX_BODY_BYTES) return problem(413, 'payload_too_large', 'Webhook body is too large', { requestId });
    const timestampHeader = request.headers.get(TIMESTAMP_HEADER) ?? '';
    const timestampSeconds = Number(timestampHeader);
    try {
      if (!Number.isFinite(timestampSeconds)) throw new WebhookVerificationError('missing_timestamp');
      assertFreshTimestamp(timestampSeconds, {
        now: Date.now(),
        toleranceSeconds: config.raw.WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
      });
    } catch (error) {
      if (error instanceof WebhookVerificationError) {
        return problem(401, error.code, 'Deploy hook timestamp is missing or stale', { requestId });
      }
      throw error;
    }
    const verified = verifyPayload({
      secret,
      payload: body,
      signature: request.headers.get(SIGNATURE_HEADER) ?? '',
      timestampSeconds,
      toleranceSeconds: config.raw.WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
    });
    if (!verified.ok) return problem(401, 'bad_signature', 'Deploy hook signature could not be verified', { requestId });
    const deliveryId = (request.headers.get(DELIVERY_HEADER) ?? '').trim();
    if (deliveryId.length === 0) return problem(400, 'missing_delivery', 'X-Foundry-Delivery is required', { requestId });
    let payload: unknown = {};
    try {
      payload = body.length > 0 ? JSON.parse(body) : {};
    } catch {
      return problem(400, 'invalid_json', 'Webhook body is not valid JSON', { requestId });
    }
    const db = getDb().db;
    const now = Date.now();
    const recorded = await recordInboundDelivery(db, { kind: 'deploy', deliveryId, event: 'deploy', payload, now });
    if (recorded.duplicate) {
      return new Response(JSON.stringify({ ok: true, duplicate: true, deliveryId }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const context = createServiceContext(db, { actor: { type: 'system', id: null, label: 'deploy-webhook:' + deliveryId } });
    const publishing = await runScheduledPublishing(context, { clock: () => new Date(now) });
    const retries = await processDueDeliveries(db, {
      now,
      masterKeyHex: config.security.masterKeyHex,
      limit: 10,
    });
    return new Response(
      JSON.stringify({ ok: true, deliveryId, published: publishing.publishedIds.length, retried: retries.retried }),
      { status: 202, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  },
  { methods: ['POST'] },
);