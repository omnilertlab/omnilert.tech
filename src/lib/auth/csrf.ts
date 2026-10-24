import 'server-only';
import { timingSafeEqual } from 'node:crypto';

/**
 * CSRF defence ([SEC-4]).
 *
 * Two independent checks gate every cookie-authenticated state-changing
 * request:
 *  1. Origin/Host match - the browser-supplied `Origin` (or `Referer` fallback)
 *     must name the same host that received the request.
 *  2. Double submit - the `X-Requested-With: XMLHttpRequest` header must be
 *     present, and when a session CSRF token exists it must also match the
 *     submitted token in constant time ([SEC-10]).
 *
 * Both checks are necessary: the header proves the request came from script
 * that a cross-site form cannot forge, and the origin check catches header
 * spoofing from a rendered cross-origin document.
 */

export const CSRF_HEADER = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'XMLHttpRequest';
export const CSRF_TOKEN_HEADER = 'x-csrf-token';

/** Methods that must never mutate state; everything else needs CSRF. */
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'] as const;

export function isSafeMethod(method: string): boolean {
  return (SAFE_METHODS as readonly string[]).includes(method.toUpperCase());
}

/** Header bag: accepts a Headers instance or a plain record. */
export type HeaderBag = Headers | Readonly<Record<string, string | undefined>>;

function headerValue(headers: HeaderBag, name: string): string | null {
  if (typeof (headers as Headers).get === 'function') return (headers as Headers).get(name);
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key ? ((headers as Record<string, string | undefined>)[key] ?? null) : null;
}

/** Extract the host (with port) from an absolute URL, or null. */
export function hostOf(value: string): string | null {
  try {
    const url = new URL(value);
    return url.host.toLowerCase();
  } catch {
    return null;
  }
}

export interface CsrfCheckInput {
  readonly method: string;
  readonly headers: HeaderBag;
  /** Host the server believes it is serving; defaults to the Host header. */
  readonly expectedHost?: string | null;
  /** The session's CSRF token, when the request is cookie-authenticated. */
  readonly sessionCsrfToken?: string | null;
  /** True when authentication came from a bearer token, not a cookie. */
  readonly bearerAuth?: boolean;
}

export interface CsrfDecision {
  readonly ok: boolean;
  readonly reason: 'safe_method' | 'bearer_token' | 'origin_mismatch' | 'missing_origin' | 'missing_requested_with' | 'missing_csrf_token' | 'csrf_token_mismatch' | 'passed';
}

/** Constant-time comparison of two CSRF tokens ([SEC-10]). */
export function csrfTokenMatches(expected: string, presented: string | null | undefined): boolean {
  if (!presented) return false;
  const left = Buffer.from(expected, 'utf8');
  const right = Buffer.from(presented, 'utf8');
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

/** Evaluate the full CSRF policy for one request ([SEC-4]). */
export function checkCsrf(input: CsrfCheckInput): CsrfDecision {
  if (isSafeMethod(input.method)) return { ok: true, reason: 'safe_method' };
  // Bearer-token requests are not cookie-authenticated, so they cannot be
  // driven by a cross-site form. The bearer itself is the proof of intent.
  if (input.bearerAuth) return { ok: true, reason: 'bearer_token' };

  const headerHost = headerValue(input.headers, 'host');
  const expectedHost = (input.expectedHost ?? headerHost ?? '').toLowerCase();
  const origin = headerValue(input.headers, 'origin');
  const referer = headerValue(input.headers, 'referer');
  const originHost = origin ? hostOf(origin) : referer ? hostOf(referer) : null;
  if (!origin && !referer) return { ok: false, reason: 'missing_origin' };
  if (!originHost || !expectedHost || originHost !== expectedHost) return { ok: false, reason: 'origin_mismatch' };

  const requestedWith = headerValue(input.headers, CSRF_HEADER);
  if (!requestedWith || requestedWith.toLowerCase() !== CSRF_HEADER_VALUE.toLowerCase()) {
    return { ok: false, reason: 'missing_requested_with' };
  }

  if (input.sessionCsrfToken) {
    const presented = headerValue(input.headers, CSRF_TOKEN_HEADER);
    if (!presented) return { ok: false, reason: 'missing_csrf_token' };
    if (!csrfTokenMatches(input.sessionCsrfToken, presented)) return { ok: false, reason: 'csrf_token_mismatch' };
  }
  return { ok: true, reason: 'passed' };
}

/** HTTP status a rejected CSRF check maps to. */
export const CSRF_FAILURE_STATUS = 403;
