import 'server-only';
import { getDb } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { findUserByEmail } from '@/lib/auth/service';
import { issueSession } from '@/lib/auth/session';
import { attachSessionCookies, jsonError, jsonOk } from '@/lib/auth/http';
import { checkCsrf } from '@/lib/auth/csrf';
import { isDevAutoLoginAllowed } from '@/lib/auth/dev-login';
import { STUDIO_PROFILE } from '@/lib/seed/studio-profile';

/**
 * POST /api/auth/dev-login - one-click owner login for local development.
 *
 * Impossible in production: {@link isDevAutoLoginAllowed} returns false whenever
 * NODE_ENV is 'production', regardless of ALLOW_DEV_AUTO_LOGIN ([SEC-2], [CFG-7]).
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const config = getConfig();
  if (!isDevAutoLoginAllowed(config.raw)) {
    return jsonError(403, 'dev_login_disabled');
  }
  const csrf = checkCsrf({ method: 'POST', headers: request.headers });
  if (!csrf.ok) return jsonError(403, 'csrf_failed', { reason: csrf.reason });

  const db = getDb().db;
  const user = await findUserByEmail(db, config.raw.ADMIN_EMAIL || 'owner@' + STUDIO_PROFILE.primaryDomain);
  if (!user) return jsonError(404, 'no_owner_account');
  const issued = await issueSession(db, user.id, { secret: config.security.sessionSecret });
  return attachSessionCookies(jsonOk({ role: user.role }, 200), issued);
}
