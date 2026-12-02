import 'server-only';
import { problem } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { getPublicProjectLogoAsset } from '@/lib/content/projects';
import { serveMedia } from '@/lib/media';
import { guardPublicMachineRoute } from '@/lib/content/agent-surfaces';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ request, requestId, params }) => {
    const unavailable = await guardPublicMachineRoute();
    if (unavailable) return unavailable;
    const asset = await getPublicProjectLogoAsset(params.slug ?? '');
    if (!asset) return problem(404, 'not_found', 'No public project logo', { requestId });
    return serveMedia({ key: asset.key, request, db: getDb().db });
  },
  { methods: ['GET', 'HEAD'] },
);
