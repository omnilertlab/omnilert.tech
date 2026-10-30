import 'server-only';
import { and, eq, isNull, lte } from 'drizzle-orm';
import type { DbClient } from '@/lib/db';
import { webhookDeliveries, webhooksOutbound } from '@/lib/db/schema';
import { createId, stableId } from '@/lib/ids';
import { isUniqueConstraintError } from '@/lib/webhooks/errors';

/**
 * Delivery ledger for inbound webhooks ([WHK-1], [WHK-2], [WHK-5]).
 *
 * Inbound deliveries use the same `webhook_deliveries` table as outbound ones,
 * through two deterministic endpoint rows (`webhook-inbound-github` and
 * `webhook-inbound-deploy`). The unique index on
 * `(webhook_id, idempotency_key)` is then the replay guard: a second POST that
 * carries the same delivery id fails the insert and is answered "duplicate"
 * without the handler touching a single project row.
 */

export type InboundWebhookKind = 'github' | 'deploy';

/** Endpoint row id per inbound source; deterministic so the ledger is stable. */
export const INBOUND_ENDPOINT_IDS = {
  github: stableId('wh_', 'inbound-github'),
  deploy: stableId('wh_', 'inbound-deploy'),
} as const satisfies Record<InboundWebhookKind, string>;

/** Names shown in the admin webhook list. */
export const INBOUND_ENDPOINT_NAMES = {
  github: 'GitHub (inbound)',
  deploy: 'Deploy hooks (inbound)',
} as const satisfies Record<InboundWebhookKind, string>;

/** Recovery ladder for failed deliveries, in milliseconds ([WHK-5]). */
export const RETRY_LADDER_MS = [30_000, 120_000, 600_000, 3_600_000, 21_600_000] as const;

/** After this many attempts a delivery is parked and no longer retried. */
export const MAX_DELIVERY_ATTEMPTS = RETRY_LADDER_MS.length;

/** Delay before the next attempt; the last rung repeats. */
export function retryDelayMs(attempt: number): number {
  const index = Math.min(Math.max(attempt, 1) - 1, RETRY_LADDER_MS.length - 1);
  return RETRY_LADDER_MS[index] ?? RETRY_LADDER_MS[RETRY_LADDER_MS.length - 1]!;
}

export type DeliveryStatus = 'succeeded' | 'failed' | 'parked' | 'pending';

/** Creates the inbound endpoint row on first use; idempotent. */
export async function ensureInboundEndpoint(db: DbClient, kind: InboundWebhookKind, now: number): Promise<string> {
  const id = INBOUND_ENDPOINT_IDS[kind];
  const existing = await db.select({ id: webhooksOutbound.id }).from(webhooksOutbound).where(eq(webhooksOutbound.id, id)).limit(1);
  if (existing.length > 0) return id;
  await db
    .insert(webhooksOutbound)
    .values({
      id,
      name: INBOUND_ENDPOINT_NAMES[kind],
      url: 'internal://inbound/' + kind,
      secretCiphertext: '',
      eventsJson: JSON.stringify([kind]),
      isActive: true,
      failureCount: 0,
      lastDeliveryAt: null,
      lastStatus: null,
      disabledAt: null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
  return id;
}

export interface RecordInboundInput {
  readonly kind: InboundWebhookKind;
  /** Stable delivery identity: GitHub's X-GitHub-Delivery, or the deploy header. */
  readonly deliveryId: string;
  readonly event: string;
  readonly payload: unknown;
  readonly headers?: Record<string, string>;
  readonly now: number;
}

export interface RecordedDelivery {
  readonly id: string;
  /** True when this delivery id was already in the ledger ([WHK-1]). */
  readonly duplicate: boolean;
}

/** Writes the ledger row; returns `duplicate: true` when the id was already seen. */
export async function recordInboundDelivery(db: DbClient, input: RecordInboundInput): Promise<RecordedDelivery> {
  const webhookId = await ensureInboundEndpoint(db, input.kind, input.now);
  const id = createId(input.now);
  const existing = await db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(and(eq(webhookDeliveries.webhookId, webhookId), eq(webhookDeliveries.idempotencyKey, input.deliveryId)))
    .limit(1);
  if (existing[0]) return { id: existing[0].id, duplicate: true };
  try {
    await db.insert(webhookDeliveries).values({
      id,
      webhookId,
      event: input.event,
      idempotencyKey: input.deliveryId,
      payloadJson: JSON.stringify(input.payload ?? {}),
      requestHeadersJson: JSON.stringify(input.headers ?? {}),
      responseStatus: null,
      responseBody: '',
      attempt: 1,
      durationMs: 0,
      succeededAt: null,
      failedAt: null,
      nextRetryAt: null,
      createdAt: input.now,
    });
    return { id, duplicate: false };
  } catch (error) {
    // The read above can lose a race with a simultaneous replay; the unique
    // index is the real guard, so a conflict means "already delivered". The
    // violation can sit anywhere down the cause chain depending on the driver
    // stack (drizzle >= 0.45 wraps SQLite errors under "Failed query"), so
    // detection walks the chain - see lib/webhooks/errors.ts.
    if (isUniqueConstraintError(error)) {
      const raced = await db
        .select({ id: webhookDeliveries.id })
        .from(webhookDeliveries)
        .where(and(eq(webhookDeliveries.webhookId, webhookId), eq(webhookDeliveries.idempotencyKey, input.deliveryId)))
        .limit(1);
      return { id: raced[0]?.id ?? id, duplicate: true };
    }
    throw error;
  }
}

export interface DeliveryResultInput {
  readonly id: string;
  readonly ok: boolean;
  readonly status?: number | null;
  readonly body?: string;
  readonly error?: string | null;
  readonly durationMs?: number;
  readonly now: number;
}

/** Records the outcome of one attempt and schedules the retry when needed. */
export async function markDeliveryResult(db: DbClient, input: DeliveryResultInput): Promise<DeliveryStatus> {
  const rows = await db
    .select({ attempt: webhookDeliveries.attempt })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.id, input.id))
    .limit(1);
  const attempt = rows[0]?.attempt ?? 1;
  if (input.ok) {
    await db
      .update(webhookDeliveries)
      .set({
        responseStatus: input.status ?? 200,
        responseBody: (input.body ?? '').slice(0, 2000),
        durationMs: input.durationMs ?? 0,
        succeededAt: input.now,
        failedAt: null,
        nextRetryAt: null,
      })
      .where(eq(webhookDeliveries.id, input.id));
    return 'succeeded';
  }
  const exhausted = attempt >= MAX_DELIVERY_ATTEMPTS;
  await db
    .update(webhookDeliveries)
    .set({
      responseStatus: input.status ?? null,
      responseBody: (input.error ?? input.body ?? '').slice(0, 2000),
      durationMs: input.durationMs ?? 0,
      failedAt: input.now,
      nextRetryAt: exhausted ? null : input.now + retryDelayMs(attempt),
    })
    .where(eq(webhookDeliveries.id, input.id));
  return exhausted ? 'parked' : 'failed';
}

/** Deliveries whose retry is due, oldest first ([WHK-5]). */
export async function dueDeliveries(
  db: DbClient,
  now: number,
  limit = 20,
): Promise<{ id: string; webhookId: string; event: string; payloadJson: string; attempt: number }[]> {
  return db
    .select({
      id: webhookDeliveries.id,
      webhookId: webhookDeliveries.webhookId,
      event: webhookDeliveries.event,
      payloadJson: webhookDeliveries.payloadJson,
      attempt: webhookDeliveries.attempt,
    })
    .from(webhookDeliveries)
    .where(and(isNull(webhookDeliveries.succeededAt), lte(webhookDeliveries.nextRetryAt, now)))
    .limit(limit);
}

/** Bumps the attempt counter before a retry is sent. */
export async function bumpDeliveryAttempt(db: DbClient, id: string, now: number): Promise<number> {
  const rows = await db.select({ attempt: webhookDeliveries.attempt }).from(webhookDeliveries).where(eq(webhookDeliveries.id, id)).limit(1);
  const attempt = (rows[0]?.attempt ?? 1) + 1;
  await db.update(webhookDeliveries).set({ attempt, nextRetryAt: null, createdAt: now }).where(eq(webhookDeliveries.id, id));
  return attempt;
}

/** Ledger rows for one inbound source, newest first (admin + tests). */
export async function listDeliveries(db: DbClient, webhookId: string, limit = 50) {
  return db
    .select({
      id: webhookDeliveries.id,
      event: webhookDeliveries.event,
      idempotencyKey: webhookDeliveries.idempotencyKey,
      responseStatus: webhookDeliveries.responseStatus,
      attempt: webhookDeliveries.attempt,
      succeededAt: webhookDeliveries.succeededAt,
      failedAt: webhookDeliveries.failedAt,
      createdAt: webhookDeliveries.createdAt,
    })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.webhookId, webhookId))
    .limit(limit);
}
