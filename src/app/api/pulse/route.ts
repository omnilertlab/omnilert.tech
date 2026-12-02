import 'server-only';
import { apiOk } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { pulseCounters } from '@/lib/pulse';
import { guardPublicMachineRoute } from '@/lib/content/agent-surfaces';
import { getStudioProfile } from '@/lib/content/studio';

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
    const unavailable = await guardPublicMachineRoute();
    if (unavailable) return unavailable;
    const [studio, counters] = await Promise.all([getStudioProfile(), pulseCounters(getDb().db, Date.now())]);
    const body = {
      pageviews7d: counters.pageviews7d,
      visitors7d: counters.visitors7d,
      ctaClicks7d: counters.ctaClicks7d,
      days: counters.days,
      projectsPublished: counters.projectsPublished,
      ...(studio.featureFlags.releasesEnabled === false ? {} : { releasesPublished: counters.releasesPublished }),
      waitlistConfirmed: counters.waitlistConfirmed,
    };
    return apiOk({ ...body }, { requestId, cacheable: true, headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
  },
  { methods: ['GET'] },
);
