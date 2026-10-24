import 'server-only';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { readSession, SESSION_COOKIE } from '@/lib/auth/session';
import { jsonError, jsonOk } from '@/lib/auth/http';
import { ensureBootstrap } from '@/lib/db/bootstrap';

/**
 * GET /api/auth/session - the current identity plus its CSRF token ([SEC-4]).
 *
 * The admin UI calls this on mount and echoes `csrfToken` in the
 * `X-CSRF-Token` header of every mutation.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  await ensureBootstrap();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? null;
  if (!token) return jsonError(401, 'unauthenticated');
  const config = getConfig();
  const session = await readSession(getDb().db, token, { secret: config.security.sessionSecret });
  if (!session) return jsonError(401, 'unauthenticated');
  return jsonOk({
    user: { id: session.userId, email: session.email, displayName: session.displayName, role: session.role },
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
  });
}