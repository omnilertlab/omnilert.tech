import 'server-only';
import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, lt, or } from 'drizzle-orm';
import type { DbExecutor } from '@/lib/db';
import { sessions, users } from '@/lib/db/schema';
import type { UserRole } from '@/lib/db/schema';
import { constantTimeEqual, hmacSha256, randomToken } from '@/lib/security/crypto';
import { systemClock, type Clock } from '@/lib/types';

/**
 * Session lifecycle ([SEC-2], [SEC-10]).
 *
 * Cookies carry an opaque 32-byte token; the database stores only
 * `HMAC-SHA256(SESSION_SECRET, token)` ([SEC-10]: secrets are never stored in
 * plaintext). Each session also carries a CSRF token used by the double-submit
 * check in `csrf.ts`. Sessions rotate on privilege change (login, TOTP step-up,
 * password change): the old row is revoked and a new token is issued, so a
 * stolen pre-rotation cookie cannot be replayed.
 */

/** Cookie names ([SEC-2]). */
export const SESSION_COOKIE = 'foundry_session';
export const CSRF_COOKIE = 'foundry_csrf';
/** Absolute session lifetime: 12 hours. */
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
/** A session idle for longer than this is treated as expired. */
export const SESSION_IDLE_SECONDS = 60 * 60;
/** Cookies are HttpOnly + SameSite=Lax, Secure on https ([SEC-2]). */
export interface CookieAttributes {
  readonly httpOnly: boolean;
  readonly sameSite: 'Lax';
  readonly secure: boolean;
  readonly path: string;
  readonly maxAge: number;
}

export function sessionCookieAttributes(secure: boolean): CookieAttributes {
  return { httpOnly: true, sameSite: 'Lax', secure, path: '/', maxAge: SESSION_TTL_SECONDS };
}

/** The cookie value is opaque and never derived from user data. */
export interface IssuedSession {
  readonly sessionId: string;
  /** Returned once to the caller; only the hash is stored. */
  readonly token: string;
  readonly csrfToken: string;
  readonly expiresAt: number;
}

export interface SessionIdentity {
  readonly sessionId: string;
  readonly userId: string;
  readonly role: UserRole;
  readonly email: string;
  readonly displayName: string;
  readonly csrfToken: string;
  readonly expiresAt: number;
}

export function hashSessionToken(secret: string, token: string): string {
  return hmacSha256(token, secret);
}

function hashContext(secret: string, value: string | null | undefined): string | null {
  if (!value) return null;
  return hmacSha256(value, secret).slice(0, 32);
}

let counter = 0;

/** Monotonic ids: timestamp + random suffix, no dependency on a UUID lib. */
function sessionId(nowMs: number): string {
  counter = (counter + 1) % 1_000_000;
  return 'ses_' + nowMs.toString(36) + '_' + counter.toString(36) + randomBytes(4).toString('hex');
}

export interface IssueSessionOptions {
  readonly secret: string;
  readonly now?: Clock;
  readonly ttlSeconds?: number;
  readonly ip?: string | null;
  readonly userAgent?: string | null;
}

/** Create and persist a new session for a user. */
export async function issueSession(
  db: DbExecutor,
  userId: string,
  options: IssueSessionOptions,
): Promise<IssuedSession> {
  const now = (options.now ?? systemClock)().getTime();
  const ttl = (options.ttlSeconds ?? SESSION_TTL_SECONDS) * 1000;
  const token = randomToken(32);
  const csrfToken = randomToken(32);
  const id = sessionId(now);
  const expiresAt = now + ttl;
  await db.insert(sessions).values({
    id,
    userId,
    tokenHash: hashSessionToken(options.secret, token),
    csrfToken,
    ipHash: hashContext(options.secret, options.ip),
    userAgentHash: hashContext(options.secret, options.userAgent),
    expiresAt,
    revokedAt: null,
    createdAt: now,
    lastSeenAt: now,
  });
  return { sessionId: id, token, csrfToken, expiresAt };
}

/** Resolve a presented token to an identity, or null when invalid/expired. */
export async function readSession(
  db: DbExecutor,
  token: string,
  options: { secret: string; now?: Clock; touch?: boolean },
): Promise<SessionIdentity | null> {
  if (!token) return null;
  const now = (options.now ?? systemClock)().getTime();
  const tokenHash = hashSessionToken(options.secret, token);
  const rows = await db
    .select({
      sessionId: sessions.id,
      userId: sessions.userId,
      csrfToken: sessions.csrfToken,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      role: users.role,
      email: users.email,
      displayName: users.displayName,
      disabledAt: users.disabledAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.disabledAt !== null) return null;
  if (now - row.lastSeenAt > SESSION_IDLE_SECONDS * 1000) return null;
  if (options.touch !== false) {
    await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.sessionId));
  }
  return {
    sessionId: row.sessionId,
    userId: row.userId,
    role: row.role,
    email: row.email,
    displayName: row.displayName,
    csrfToken: row.csrfToken,
    expiresAt: row.expiresAt,
  };
}

/** Revoke one session (logout). Idempotent. */
export async function revokeSession(db: DbExecutor, sessionId: string, now: Clock = systemClock): Promise<boolean> {
  const result = await db
    .update(sessions)
    .set({ revokedAt: now().getTime() })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  return Number(result.rowsAffected ?? 0) > 0;
}

/** Revoke every live session for a user (privilege change, "sign out everywhere"). */
export async function revokeAllSessions(db: DbExecutor, userId: string, now: Clock = systemClock): Promise<number> {
  const result = await db
    .update(sessions)
    .set({ revokedAt: now().getTime() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  return Number(result.rowsAffected ?? 0);
}

/**
 * Rotate a session in place: revoke the presented one and issue a fresh token
 * for the same user ([SEC-2] rotation on privilege change).
 */
export async function rotateSession(
  db: DbExecutor,
  current: { sessionId: string; userId: string },
  options: IssueSessionOptions,
): Promise<IssuedSession> {
  await revokeSession(db, current.sessionId, options.now ?? systemClock);
  return issueSession(db, current.userId, options);
}

/** Delete rows that are expired or revoked long ago (housekeeping). */
export async function purgeDeadSessions(db: DbExecutor, now: Clock = systemClock, graceSeconds = 86_400): Promise<number> {
  const nowMs = now().getTime();
  const result = await db
    .delete(sessions)
    .where(or(lt(sessions.expiresAt, nowMs - graceSeconds * 1000), lt(sessions.revokedAt, nowMs - graceSeconds * 1000)));
  return Number(result.rowsAffected ?? 0);
}

/** Constant-time CSRF token comparison ([SEC-10]). */
export function csrfTokensMatch(expected: string, presented: string): boolean {
  if (!expected || !presented) return false;
  return constantTimeEqual(expected, presented);
}
