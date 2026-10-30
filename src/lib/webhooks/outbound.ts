import 'server-only';
import { desc, eq } from 'drizzle-orm';
import type { DbClient } from '@/lib/db';
import { webhookDeliveries, webhooksOutbound } from '@/lib/db/schema';
import { decrypt, encrypt, isEnvelope } from '@/lib/security/crypto';
import { assertSafeExternalUrl, SsrfBlockedError } from '@/lib/security/ssrf';
import { signatureHeaders } from '@/lib/security/webhook-sig';
import { createId } from '@/lib/ids';
import {
  bumpDeliveryAttempt,
  dueDeliveries,
  markDeliveryResult,
  type DeliveryStatus,
} from '@/lib/webhooks/ledger';
import { isUniqueConstraintError } from '@/lib/webhooks/errors';

/**
 * Signed outbound webhooks ([WHK-3]).
 *
 * Every subscriber is verified before the first byte leaves the process: the URL
 * must pass {@link assertSafeExternalUrl} so a stored webhook can never be used to
 * reach the metadata service or a private network. Payloads are signed with
 * {@link signatureHeaders}, which binds the body to a timestamp; a failure is
 * retried on the ladder in `ledger.ts` and parked after the last rung.
 */

export const WEBHOOK_TIMEOUT_MS = 10_000;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface DispatchOptions {
  readonly event: string;
  readonly payload: Record<string, unknown>;
  /** Stable key so a redelivered event cannot fan out twice ([WHK-5]). */
  readonly idempotencyKey: string;
  readonly now: number;
  readonly fetch?: FetchLike;
  readonly masterKeyHex: string;
  /** Restricts delivery to one endpoint (tests and manual replay). */
  readonly webhookId?: string;
}

export interface DispatchSummary {
  readonly delivered: number;
  readonly failed: number;
  readonly skipped: number;
  readonly deliveryIds: string[];
}

function parseEvents(eventsJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(eventsJson);
    return Array.isArray(parsed) ? parsed.map((entry) => String(entry)) : [];
  } catch {
    return [];
  }
}

/** Sends one signed request and records the outcome in the ledger. */
async function deliver(
  db: DbClient,
  endpoint: { id: string; url: string; secretCiphertext: string },
  delivery: { id: string; attempt: number },
  payloadJson: string,
  options: DispatchOptions,
): Promise<DeliveryStatus> {
  const fetchImpl: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  let secret = '';
  if (endpoint.secretCiphertext.length > 0) {
    secret = isEnvelope(endpoint.secretCiphertext)
      ? decrypt(endpoint.secretCiphertext, options.masterKeyHex)
      : endpoint.secretCiphertext;
  }
  const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': 'Atelier-Foundry-Webhooks/1' };
  if (secret.length > 0) Object.assign(headers, signatureHeaders(payloadJson, secret, () => new Date(options.now)));
  const startedAt = Date.now();
  try {
    const response = await fetchImpl(endpoint.url, {
      method: 'POST',
      headers,
      body: payloadJson,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    const body = await response.text().catch(() => '');
    return markDeliveryResult(db, {
      id: delivery.id,
      ok: response.ok,
      status: response.status,
      body,
      error: response.ok ? null : 'HTTP ' + String(response.status),
      durationMs: Date.now() - startedAt,
      now: options.now,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return markDeliveryResult(db, {
      id: delivery.id,
      ok: false,
      error: message,
      durationMs: Date.now() - startedAt,
      now: options.now,
    });
  }
}

/** Fans one event out to every active subscriber that asked for it. */
export async function dispatchEvent(db: DbClient, options: DispatchOptions): Promise<DispatchSummary> {
  const endpoints = await db.select().from(webhooksOutbound).where(eq(webhooksOutbound.isActive, true));
  const summary = { delivered: 0, failed: 0, skipped: 0, deliveryIds: [] as string[] };
  const payloadJson = JSON.stringify(options.payload);
  for (const endpoint of endpoints) {
    if (options.webhookId !== undefined && endpoint.id !== options.webhookId) continue;
    if (options.webhookId === undefined && !parseEvents(endpoint.eventsJson).includes(options.event)) continue;
    try {
      // A stored URL is untrusted input: refuse private hosts before sending.
      assertSafeExternalUrl(endpoint.url);
    } catch (error) {
      summary.skipped += 1;
      const reason = error instanceof SsrfBlockedError ? error.message : 'unsafe_webhook_url';
      await db
        .update(webhooksOutbound)
        .set({ failureCount: endpoint.failureCount + 1, lastStatus: null, updatedAt: options.now })
        .where(eq(webhooksOutbound.id, endpoint.id));
      // Recorded so the admin can see why nothing was sent.
      const id = createId(options.now);
      await db.insert(webhookDeliveries).values({
        id,
        webhookId: endpoint.id,
        event: options.event,
        idempotencyKey: options.idempotencyKey,
        payloadJson,
        requestHeadersJson: '{}',
        responseStatus: null,
        responseBody: reason.slice(0, 500),
        attempt: 1,
        durationMs: 0,
        succeededAt: null,
        failedAt: options.now,
        nextRetryAt: null,
        createdAt: options.now,
      }).onConflictDoNothing();
      summary.deliveryIds.push(id);
      continue;
    }
    const id = createId(options.now);
    try {
      await db.insert(webhookDeliveries).values({
        id,
        webhookId: endpoint.id,
        event: options.event,
        idempotencyKey: options.idempotencyKey,
        payloadJson,
        requestHeadersJson: '{}',
        responseStatus: null,
        responseBody: '',
        attempt: 1,
        durationMs: 0,
        succeededAt: null,
        failedAt: null,
        nextRetryAt: null,
        createdAt: options.now,
      });
    } catch (error) {
      // Already delivered under this idempotency key: exactly-once fan-out.
      // The violation can sit anywhere down the cause chain depending on the
      // driver stack (drizzle >= 0.45 wraps SQLite errors under "Failed
      // query"), so detection walks the chain - see lib/webhooks/errors.ts.
      if (isUniqueConstraintError(error)) {
        summary.skipped += 1;
        continue;
      }
      throw error;
    }
    const status = await deliver(db, endpoint, { id, attempt: 1 }, payloadJson, options);
    await db
      .update(webhooksOutbound)
      .set({ lastDeliveryAt: options.now, lastStatus: status === 'succeeded' ? 200 : null, updatedAt: options.now })
      .where(eq(webhooksOutbound.id, endpoint.id));
    if (status === 'succeeded') summary.delivered += 1;
    else summary.failed += 1;
    summary.deliveryIds.push(id);
  }
  return summary;
}

/** Retries every delivery whose ladder rung is due ([WHK-5]). */
export async function processDueDeliveries(db: DbClient, options: { now: number; masterKeyHex: string; fetch?: FetchLike; limit?: number }): Promise<{ retried: number; delivered: number; failed: number }> {
  const due = await dueDeliveries(db, options.now, options.limit ?? 20);
  let retried = 0;
  let delivered = 0;
  let failed = 0;
  for (const entry of due) {
    const endpoint = await db.select().from(webhooksOutbound).where(eq(webhooksOutbound.id, entry.webhookId)).limit(1);
    const record = endpoint[0];
    if (!record) continue;
    const attempt = await bumpDeliveryAttempt(db, entry.id, options.now);
    retried += 1;
    const status = await deliver(db, record, { id: entry.id, attempt }, entry.payloadJson, {
      event: entry.event,
      payload: {},
      idempotencyKey: entry.payloadJson,
      now: options.now,
      masterKeyHex: options.masterKeyHex,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    if (status === 'succeeded') delivered += 1;
    else failed += 1;
  }
  return { retried, delivered, failed };
}

/** Encrypts a subscriber secret for storage ([SEC-7]). */
export function sealWebhookSecret(secret: string, masterKeyHex: string): string {
  return encrypt(secret, masterKeyHex);
}

/** Active subscribers, newest first (admin surface). */
export async function listWebhooks(db: DbClient) {
  return db
    .select({
      id: webhooksOutbound.id,
      name: webhooksOutbound.name,
      url: webhooksOutbound.url,
      eventsJson: webhooksOutbound.eventsJson,
      isActive: webhooksOutbound.isActive,
      failureCount: webhooksOutbound.failureCount,
      lastStatus: webhooksOutbound.lastStatus,
      lastDeliveryAt: webhooksOutbound.lastDeliveryAt,
    })
    .from(webhooksOutbound)
    .orderBy(desc(webhooksOutbound.createdAt));
}

/** Creates or replaces a subscriber; the secret is sealed before it is stored. */
export async function upsertWebhook(
  db: DbClient,
  input: { id: string; name: string; url: string; events: string[]; secret?: string; masterKeyHex: string; now: number },
): Promise<void> {
  assertSafeExternalUrl(input.url);
  const sealed = input.secret === undefined ? '' : sealWebhookSecret(input.secret, input.masterKeyHex);
  const existing = await db.select({ id: webhooksOutbound.id }).from(webhooksOutbound).where(eq(webhooksOutbound.id, input.id)).limit(1);
  if (existing.length === 0) {
    await db.insert(webhooksOutbound).values({
      id: input.id,
      name: input.name,
      url: input.url,
      secretCiphertext: sealed,
      eventsJson: JSON.stringify(input.events),
      isActive: true,
      failureCount: 0,
      lastDeliveryAt: null,
      lastStatus: null,
      disabledAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    });
    return;
  }
  await db
    .update(webhooksOutbound)
    .set({
      name: input.name,
      url: input.url,
      eventsJson: JSON.stringify(input.events),
      updatedAt: input.now,
      ...(input.secret === undefined ? {} : { secretCiphertext: sealed }),
    })
    .where(eq(webhooksOutbound.id, input.id));
}