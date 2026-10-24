import 'server-only';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { verifyLogin } from '@/lib/auth/service';
import { issueSession } from '@/lib/auth/session';
import { attachSessionCookies, jsonError, jsonOk } from '@/lib/auth/http';
import { getAuthLimits, limitKey } from '@/lib/auth/rate-limits';
import { checkCsrf } from '@/lib/auth/csrf';
import { ensureBootstrap } from '@/lib/db/bootstrap';

/**
 * POST /api/auth/login - password step ([SEC-2], [SEC-3], [SEC-4]).
 *
 * Always answers 401 with the same body for a wrong password, an unknown email
 * and a disabled account, so the endpoint cannot be used to enumerate accounts.
 * When the account has TOTP enabled no session cookie is issued here: the second
 * step at /api/auth/totp must pass first.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ email: z.string().min(3).max(320), password: z.string().min(1).max(200) });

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
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) return jsonError(400, 'invalid_input');
  const email = parsed.data.email.trim().toLowerCase();

  const limits = await getAuthLimits();
  const gate = await limits.login.check('login', limitKey(email));
  if (!gate.allowed) return jsonError(429, 'rate_limited', { resetAt: gate.resetAt });

  const db = getDb().db;
  const outcome = await verifyLogin(db, email, parsed.data.password);
  if (outcome.status === 'totp_required') {
    return jsonOk({ requiresTotp: true }, 200);
  }
  if (outcome.status !== 'ok') return jsonError(401, 'invalid_credentials');

  const config = getConfig();
  const issued = await issueSession(db, outcome.user.id, {
    secret: config.security.sessionSecret,
    ip: request.headers.get('x-forwarded-for'),
    userAgent: request.headers.get('user-agent'),
  });
  return attachSessionCookies(jsonOk({ requiresTotp: false }, 200), issued);
}