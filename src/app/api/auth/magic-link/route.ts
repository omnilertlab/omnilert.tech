import 'server-only';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { consumeMagicLink, createMagicLink, magicLinkEmail, magicLinkUrl, MAGIC_LINK_TTL_SECONDS } from '@/lib/auth/magic';
import { issueSession } from '@/lib/auth/session';
import { attachSessionCookies, jsonError, jsonOk } from '@/lib/auth/http';
import { getAuthLimits, limitKey } from '@/lib/auth/rate-limits';
import { checkCsrf } from '@/lib/auth/csrf';
import { getMailer } from '@/lib/email';
import { getPublicBaseUrl, getStudioProfile } from '@/lib/content/studio';
import { ensureBootstrap } from '@/lib/db/bootstrap';

/**
 * Magic-link login ([SEC-2], [SEC-4]).
 *
 * POST always answers 202 with the same body, whether or not the address has an
 * account: that is what stops the endpoint from enumerating users. In
 * zero-environment mode the mail lands in .data/mailbox/ instead of being sent.
 * GET consumes the token and redirects to /admin with a session cookie.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestSchema = z.object({ email: z.string().email().max(320) });

export async function POST(request: Request): Promise<Response> {
  await ensureBootstrap();
  const csrf = checkCsrf({ method: 'POST', headers: request.headers });
  if (!csrf.ok) return jsonError(403, 'csrf_failed', { reason: csrf.reason });

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError(400, 'invalid_json');
  }
  const parsed = requestSchema.safeParse(payload);
  if (!parsed.success) return jsonError(400, 'invalid_input');

  const email = parsed.data.email.trim().toLowerCase();
  const limits = await getAuthLimits();
  const gate = await limits.magicLink.check('magic-link', limitKey(email));
  if (!gate.allowed) return jsonError(429, 'rate_limited', { resetAt: gate.resetAt });

  const config = getConfig();
  const db = getDb().db;
  const link = await createMagicLink(db, { email, secret: config.security.sessionSecret });
  // Only deliver when the address belongs to an enabled account. The response is
  // identical either way, so nothing is revealed here.
  if (link.userId) {
    const [studio, baseUrl] = await Promise.all([getStudioProfile(), getPublicBaseUrl()]);
    const body = magicLinkEmail(magicLinkUrl(baseUrl, link.token), studio.studioName);
    await getMailer().send({ to: email, subject: body.subject, text: body.text, html: body.html, tag: 'magic-link' });
  }
  return jsonOk({ sent: true, expiresInSeconds: MAGIC_LINK_TTL_SECONDS }, 202);
}

export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  const config = getConfig();
  const db = getDb().db;
  const outcome = await consumeMagicLink(db, token);
  if (outcome.status !== 'ok') {
    const reason = outcome.status === 'invalid' ? 'invalid_token' : outcome.status;
    return jsonError(401, reason);
  }
  const issued = await issueSession(db, outcome.userId, {
    secret: config.security.sessionSecret,
    ip: request.headers.get('x-forwarded-for'),
    userAgent: request.headers.get('user-agent'),
  });
  const response = new Response(null, { status: 302, headers: { Location: '/admin' } });
  return attachSessionCookies(response, issued);
}