import 'server-only';
import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { CSRF_COOKIE, SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieAttributes, type IssuedSession } from '@/lib/auth/session';

/**
 * Cookie plumbing shared by the auth route handlers ([SEC-2]).
 *
 * The session cookie is HttpOnly + SameSite=Lax (Secure when the request is
 * already over https). The CSRF cookie is deliberately readable by script so the
 * admin UI can echo it in the `X-CSRF-Token` header ([SEC-4]); the value is also
 * bound to the session row, so a forged cookie alone is useless.
 */

/** True when the deployed base URL is https, so cookies can be Secure. */
export function isSecureContext(baseUrl: string = getConfig().raw.APP_BASE_URL ?? (getConfig().isProduction ? 'https://configured.invalid' : 'http://localhost:3000')): boolean {
  return baseUrl.startsWith('https://');
}

/** Cookie-bearing response (a NextResponse so `cookies.set` is available). */
function asCookieResponse(response: Response): NextResponse {
  if (response instanceof NextResponse) return response;
  return new NextResponse(response.body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

/** Attach the session + CSRF cookies to a response. */
export function attachSessionCookies(input: Response, issued: IssuedSession): NextResponse {
  const response = asCookieResponse(input);
  const secure = isSecureContext();
  const base = sessionCookieAttributes(secure);
  // next/cookies spells sameSite lowercase; the session module keeps the
  // wire-format casing that the Set-Cookie header requires.
  const attributes = { httpOnly: base.httpOnly, sameSite: 'lax', secure: base.secure, path: base.path, maxAge: base.maxAge } as const;
  response.cookies.set({ name: SESSION_COOKIE, value: issued.token, ...attributes });
  response.cookies.set({ name: CSRF_COOKIE, value: issued.csrfToken, ...attributes, httpOnly: false });
  return response;
}

/** Clear both auth cookies (logout). */
export function clearSessionCookies(input: Response): NextResponse {
  const response = asCookieResponse(input);
  const secure = isSecureContext();
  response.cookies.set({ name: SESSION_COOKIE, value: '', httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 0 });
  response.cookies.set({ name: CSRF_COOKIE, value: '', httpOnly: false, sameSite: 'lax', secure, path: '/', maxAge: 0 });
  return response;
}

/** Standard JSON error body. */
export function jsonError(status: number, error: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ ok: false, error, ...extra }, { status });
}

/** Standard JSON success body. */
export function jsonOk(body: Record<string, unknown>, status = 200): Response {
  return Response.json({ ok: true, ...body }, { status });
}

export const SESSION_COOKIE_MAX_AGE = SESSION_TTL_SECONDS;
