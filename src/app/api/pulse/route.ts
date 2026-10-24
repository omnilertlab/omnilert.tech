import 'server-only';
import { apiOk } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { pulseCounters } from '@/lib/pulse';

/**
 * GET /api/pulse - anonymised counters ([PRIV-2]).
 *
 * Aggregates only: no paths, referrers, countries or visitor identifiers leave
 * this endpoint, so the response cannot be used to single anybody out.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ requestId }) => {
    const counters = await pulseCounters(getDb().db, Date.now());
    return apiOk({ ...counters }, { requestId, cacheable: true, headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
  },
  { methods: ['GET'] },
);
