import 'server-only';
import { and, eq } from 'drizzle-orm';
import type { DbExecutor } from '@/lib/db';
import { apiIdempotencyKeys } from '@/lib/db/schema';
import { sha256 } from '@/lib/security/crypto';
import { ApiError } from '@/lib/api';
import { systemClock, type Clock } from '@/lib/types';

/**
 * Idempotent machine writes ([AGT-10]).
 *
 * An agent that retries a `POST` with the same `Idempotency-Key` after a timeout
 * must not create a second resource. The first response is stored against
 * (actor, key, method, path) and replayed verbatim, flagged with
 * `Idempotent-Replay: true` so the client can tell a replay from a fresh write.
 * A replay with a DIFFERENT body is refused with 422 `idempotency_conflict`:
 * silently answering the first response would hide a real client bug.
 */

/** Header carrying the caller's replay key ([AGT-10]). */
export const IDEMPOTENCY_HEADER = 'idempotency-key';

/** Header telling the caller that this response was replayed, not re-executed. */
export const IDEMPOTENCY_REPLAY_HEADER = 'Idempotent-Replay';

/** Longest key honoured, matching the common Stripe-style limit. */
export const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

export interface StoredResponse {
  readonly status: number;
  readonly body: string;
}

/** The key on the request, validated; null when the caller sent none. */
export function idempotencyKeyOf(request: Request): string | null {
  const raw = request.headers.get(IDEMPOTENCY_HEADER);
  if (raw === null) return null;
  const key = raw.trim();
  if (key.length === 0 || key.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw new ApiError(422, 'invalid_idempotency_key', 'Idempotency-Key must be 1-' + String(MAX_IDEMPOTENCY_KEY_LENGTH) + ' characters');
  }
  if (!/^[A-Za-z0-9._:-]+$/.test(key)) {
    throw new ApiError(422, 'invalid_idempotency_key', 'Idempotency-Key may only contain letters, digits, dot, underscore, colon and dash');
  }
  return key;
}

/** Stable identity of the actor making the request ([AGT-10]). */
export function actorKeyFor(actor: { readonly kind: string; readonly userId: string }, tokenId?: string | null): string {
  return actor.kind === 'token' && tokenId ? 'token:' + tokenId : 'user:' + actor.userId;
}

async function findStored(
  db: DbExecutor,
  actorKey: string,
  key: string,
  method: string,
  path: string,
): Promise<(StoredResponse & { readonly requestHash: string }) | null> {
  const rows = await db
    .select()
    .from(apiIdempotencyKeys)
    .where(
      and(
        eq(apiIdempotencyKeys.actorKey, actorKey),
        eq(apiIdempotencyKeys.idempotencyKey, key),
        eq(apiIdempotencyKeys.method, method),
        eq(apiIdempotencyKeys.path, path),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return { status: row.responseStatus, body: row.responseBody, requestHash: row.requestHash };
}

/**
 * Runs `handler` at most once per idempotency key.
 *
 * The body is hashed before the handler runs, so a mismatched retry is caught
 * even though the first attempt may have failed. A failed attempt (5xx) is still
 * recorded: replaying a crash is not better than seeing it again.
 */
export async function withIdempotency(
  db: DbExecutor,
  input: {
    readonly request: Request;
    readonly actorKey: string;
    readonly rawBody: string;
    readonly requestId: string;
    readonly clock?: Clock;
  },
  handler: () => Promise<Response>,
): Promise<Response> {
  const clock = input.clock ?? systemClock;
  const key = idempotencyKeyOf(input.request);
  if (key === null) return handler();
  const method = input.request.method.toUpperCase();
  const path = new URL(input.request.url).pathname;
  const requestHash = sha256(input.rawBody);

  const stored = await findStored(db, input.actorKey, key, method, path);
  if (stored) {
    if (stored.requestHash !== requestHash) {
      throw new ApiError(422, 'idempotency_conflict', 'Idempotency-Key was already used with a different body', {
        idempotencyKey: key,
      });
    }
    return new Response(stored.body, {
      status: stored.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, private',
        [IDEMPOTENCY_REPLAY_HEADER]: 'true',
        'X-Request-Id': input.requestId,
      },
    });
  }

  const response = await handler();
  const body = await response.clone().text();
  // A dry run changes nothing, so it must not consume the key: the real call
  // that follows a preview has to execute for real.
  if (response.headers.get('X-Foundry-Dry-Run') === 'true') return response;
  await db
    .insert(apiIdempotencyKeys)
    .values({
      id: 'idk_' + sha256(input.actorKey + '|' + key + '|' + method + '|' + path).slice(0, 24),
      actorKey: input.actorKey,
      idempotencyKey: key,
      method,
      path,
      requestHash,
      responseStatus: response.status,
      responseBody: body,
      createdAt: clock().getTime(),
    })
    .onConflictDoNothing();
  const headers = new Headers(response.headers);
  headers.set(IDEMPOTENCY_REPLAY_HEADER, 'false');
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}