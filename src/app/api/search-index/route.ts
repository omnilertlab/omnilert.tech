import 'server-only';
import { apiOk } from '@/lib/api';
import { route } from '@/lib/api/route';
import { buildSearchIndex, searchIndexEtag } from '@/lib/search';
import { guardPublicMachineRoute } from '@/lib/content/agent-surfaces';

/**
 * GET /api/search-index - the document set the search page filters ([SRCH-*]).
 *
 * Public projects only, and the same shape `/search` consumes, so an index and a
 * rendered search can never disagree. A strong ETag makes repeat fetches cheap.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ request }) => {
    const unavailable = await guardPublicMachineRoute();
    if (unavailable) return unavailable;
    const index = await buildSearchIndex(Date.now());
    const etag = searchIndexEtag(index);
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag } });
    }
    return apiOk({ ...index }, { cacheable: true, headers: { ETag: etag } });
  },
  { methods: ['GET'] },
);
