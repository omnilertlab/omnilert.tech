import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import type { DbExecutor } from '@/lib/db';
import { readSession, SESSION_COOKIE, type SessionIdentity } from '@/lib/auth/session';
import { atLeast, can, scopeSatisfied, type Capability } from '@/lib/auth/rbac';
import { readApiToken, type TokenIdentity } from '@/lib/auth/tokens';
import type { UserRole } from '@/lib/db/schema';
import { systemClock, type Clock } from '@/lib/types';

/**
 * Server-side session accessors for server components and route handlers.
 *
 * `getCurrentSession()` reads the `foundry_session` cookie and resolves it
 * through `readSession`, returning null for anonymous or expired callers. The
 * guard helpers below are the only place a page decides whether to render,
 * redirect or refuse: `requireCapability` redirects to /admin/login when there is
 * no session and throws a 403 when the role is short of the capability.
 */

/** The active database handle (singleton). */
export function activeDb(): DbExecutor {
  return getDb().db;
}

/** Secrets resolved from config ([CFG-4]); deterministic in development. */
export function authSecrets(): { sessionSecret: string; masterKeyHex: string } {
  const security = getConfig().security;
  return { sessionSecret: security.sessionSecret, masterKeyHex: security.masterKeyHex };
}

/** Resolve the current session from the cookie jar, or null. */
export async function getCurrentSession(clock: Clock = systemClock): Promise<SessionIdentity | null> {
  let jar: { get(name: string): { value: string } | undefined };
  try {
    jar = await cookies();
  } catch {
    // When called outside a Next.js request store (for example, in a direct
    // handler call from an integration test), there is no session cookie.
    return null;
  }
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { sessionSecret } = authSecrets();
  return readSession(activeDb(), token, { secret: sessionSecret, now: clock });
}

/** Resolve a session from an explicit token (route handlers with a header). */
export async function getSessionFromToken(token: string | null, clock: Clock = systemClock): Promise<SessionIdentity | null> {
  if (!token) return null;
  const { sessionSecret } = authSecrets();
  return readSession(activeDb(), token, { secret: sessionSecret, now: clock });
}

/** Thrown when an authenticated actor lacks a capability; maps to 403. */
export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = 'forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** Require a capability, redirecting anonymous callers to the admin login. */
export function requireCapability(session: SessionIdentity | null, capability: Capability): SessionIdentity {
  if (!session) redirect('/admin/login');
  if (!can(session.role, capability)) throw new ForbiddenError('role ' + session.role + ' cannot ' + capability);
  return session;
}

/** Require at least a minimum role (ordered ladder). */
export function requireRole(session: SessionIdentity | null, minimum: UserRole): SessionIdentity {
  if (!session) redirect('/admin/login');
  if (!atLeast(session.role, minimum)) throw new ForbiddenError('role ' + session.role + ' is below ' + minimum);
  return session;
}

/**
 * Bearer-token authentication for the machine-facing admin API ([SEC-3]).
 *
 * Returns the token identity when the `Authorization: Bearer fnd_...` header
 * carries a live token, otherwise null. Missing or revoked tokens are anonymous,
 * not errors: the caller decides the status code.
 */
export async function getBearerToken(request: Request, clock: Clock = systemClock): Promise<TokenIdentity | null> {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match || !match[1]) return null;
  const { sessionSecret } = authSecrets();
  return readApiToken(activeDb(), sessionSecret, match[1], clock);
}

/**
 * What `requireAuth` resolved: either a cookie session or a bearer token.
 *
 * `role` and `label` are the actor fields callers store on a mutation; `scopes`
 * is empty for a cookie session, which is authorised by role alone.
 */
export interface AuthActor {
  readonly kind: 'session' | 'token';
  readonly role: UserRole;
  readonly label: string;
  readonly userId: string;
  readonly scopes: readonly string[];
  readonly session: SessionIdentity | null;
  readonly token: TokenIdentity | null;
}

/** Raised when an actor is authenticated but holds no token for the required scope. */
export class MissingScopeError extends ForbiddenError {
  readonly scope: string;
  constructor(scope: string) {
    super('token lacks the ' + scope + ' scope');
    this.name = 'MissingScopeError';
    this.scope = scope;
  }
}

/**
 * The brief's SEC-3 guard: `requireAuth()` on every admin route and action.
 *
 * Resolves the caller from a bearer token first, then the session cookie, and
 * enforces an optional capability (via `requireCapability`/`requireRole`) and an
 * optional token scope (via the same `scopeSatisfied` used by `tokenAllows`).
 * Anonymous callers are redirected for pages and refused for the API, which the
 * `mode` argument selects. All logic lives in the existing helpers; this function
 * only decides which of them applies.
 */
export interface RequireAuthOptions {
  readonly capability?: Capability;
  readonly minimumRole?: UserRole;
  /** Token scope a bearer token must carry; ignored for cookie sessions. */
  readonly scope?: string;
  /** `page` redirects anonymous callers, `api` throws UnauthenticatedError. */
  readonly mode?: 'page' | 'api';
  readonly request?: Request;
  readonly clock?: Clock;
  readonly session?: SessionIdentity | null;
}

/** Thrown for an anonymous API caller; maps to 401. */
export class UnauthenticatedError extends Error {
  readonly status = 401;
  constructor(message = 'unauthenticated') {
    super(message);
    this.name = 'UnauthenticatedError';
  }
}

export async function requireAuth(options: RequireAuthOptions = {}): Promise<AuthActor> {
  const mode = options.mode ?? 'page';
  const clock = options.clock ?? systemClock;

  const token = options.request ? await getBearerToken(options.request, clock) : null;
  if (token) {
    if (options.capability && !can(token.role, options.capability)) {
      throw new ForbiddenError('role ' + token.role + ' cannot ' + options.capability);
    }
    if (options.minimumRole && !atLeast(token.role, options.minimumRole)) {
      throw new ForbiddenError('role ' + token.role + ' is below ' + options.minimumRole);
    }
    if (options.scope && !scopeSatisfied(token.scopes, options.scope)) {
      throw new MissingScopeError(options.scope);
    }
    return {
      kind: 'token',
      role: token.role,
      label: 'token:' + token.tokenId,
      userId: token.userId,
      scopes: token.scopes,
      session: null,
      token,
    };
  }

  const session = options.session !== undefined ? options.session : await getCurrentSession(clock);
  if (!session) {
    if (mode === 'api') throw new UnauthenticatedError();
    redirect('/admin/login');
  }
  const checked = options.capability
    ? requireCapability(session, options.capability)
    : options.minimumRole
      ? requireRole(session, options.minimumRole)
      : requireSession(session);
  return {
    kind: 'session',
    role: checked.role,
    label: checked.email,
    userId: checked.userId,
    scopes: [],
    session: checked,
    token: null,
  };
}

/** Require any authenticated session. */
export function requireSession(session: SessionIdentity | null): SessionIdentity {
  if (!session) redirect('/admin/login');
  return session;
}