import 'server-only';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { readSession, revokeSession, SESSION_COOKIE } from '@/lib/auth/session';
import { checkCsrf } from '@/lib/auth/csrf';
import { clearSessionCookies, jsonError, jsonOk } from '@/lib/auth/http';
import { ensureBootstrap } from '@/lib/db/bootstrap';

/**
 * POST /api/auth/logout - revoke the session and clear cookies ([SEC-4]).
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  await ensureBootstrap();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? null;
  const config = getConfig();
  const db = getDb().db;
  const session = token ? await readSession(db, token, { secret: config.security.sessionSecret, touch: false }) : null;

  const csrf = checkCsrf({
    method: 'POST',
    headers: request.headers,
    sessionCsrfToken: session?.csrfToken ?? null,
  });
  if (!csrf.ok) return jsonError(403, 'csrf_failed', { reason: csrf.reason });

  if (session) await revokeSession(db, session.sessionId);
  return clearSessionCookies(jsonOk({}));
}