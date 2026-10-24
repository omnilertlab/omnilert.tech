import 'server-only';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { serveMedia } from '@/lib/media';

/**
 * GET /api/media/[...key] - serves stored assets ([MED-*], [SEC-12]).
 *
 * The key is validated before the store is read, so `..`, absolute paths, schemes
 * and control characters are a 400. Responses carry a strong ETag, answer
 * `If-None-Match` with 304, and support a single byte range.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ request }) => {
    const url = new URL(request.url);
    const key = decodeURIComponent(url.pathname.replace(/^\/api\/media\//, ''));
    return serveMedia({ key, request, db: getDb().db });
  },
  { methods: ['GET', 'HEAD'] },
);