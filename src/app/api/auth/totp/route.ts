import 'server-only';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { findUserByEmail, verifySecondFactor } from '@/lib/auth/service';
import { issueSession } from '@/lib/auth/session';
import { attachSessionCookies, jsonError, jsonOk } from '@/lib/auth/http';
import { getAuthLimits, limitKey } from '@/lib/auth/rate-limits';
import { checkCsrf } from '@/lib/auth/csrf';
import { ensureBootstrap } from '@/lib/db/bootstrap';

/**
 * POST /api/auth/totp - second factor ([SEC-2], [SEC-3], [SEC-4]).
 *
 * Accepts either a 6-digit TOTP code or one of the eight single-use recovery
 * codes. A recovery code is burned on success. The session cookie is issued only
 * after this step passes, so a password alone never yields a usable session.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z
  .object({ email: z.string().min(3).max(320).optional(), code: z.string().min(4).max(20).optional(), recoveryCode: z.string().min(4).max(40).optional() })
  .refine((value) => Boolean(value.code ?? value.recoveryCode), { message: 'code or recoveryCode is required' });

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
  if (!parsed.data.email) return jsonError(400, 'invalid_input');

  const email = parsed.data.email.trim().toLowerCase();
  const limits = await getAuthLimits();
  const gate = await limits.totp.check('totp', limitKey(email));
  if (!gate.allowed) return jsonError(429, 'rate_limited', { resetAt: gate.resetAt });

  const db = getDb().db;
  const user = await findUserByEmail(db, email);
  if (!user || user.disabledAt !== null) return jsonError(401, 'invalid_code');

  const config = getConfig();
  const submitted = parsed.data.code ?? parsed.data.recoveryCode ?? '';
  const outcome = await verifySecondFactor(db, user, config.security, submitted);
  if (outcome !== 'ok') return jsonError(401, 'invalid_code');

  const issued = await issueSession(db, user.id, {
    secret: config.security.sessionSecret,
    ip: request.headers.get('x-forwarded-for'),
    userAgent: request.headers.get('user-agent'),
  });
  return attachSessionCookies(jsonOk({}, 200), issued);
}