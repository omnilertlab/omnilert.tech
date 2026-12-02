import 'server-only';
import { route } from '@/lib/api/route';
import { buildOpenApiDocument } from '@/lib/openapi';
import { getStudioProfile } from '@/lib/content/studio';
import { guardPublicMachineRoute } from '@/lib/content/agent-surfaces';

/**
 * GET /api/openapi.json ([AGT-11]).
 *
 * Generated from the route registry, so it cannot drift: a documented path that
 * does not exist, or a route that is not documented, fails the integration test.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Studio name for the document title; a bare database still serves a valid document. */
async function studioName(): Promise<string> {
  try {
    const profile = await getStudioProfile();
    return profile.studioName;
  } catch {
    return 'Studio';
  }
}

export const GET = route(
  async ({ request }) => {
    const unavailable = await guardPublicMachineRoute();
    if (unavailable) return unavailable;
    const url = new URL(request.url);
    const document = buildOpenApiDocument({ baseUrl: url.origin, title: (await studioName()) + ' API' });
    const body = JSON.stringify(document);
    const etag = 'W/"openapi-' + String(body.length) + '"';
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag } });
    }
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        ETag: etag,
        'Access-Control-Allow-Origin': '*',
      },
    });
  },
  { methods: ['GET'], skipBootstrap: true },
);