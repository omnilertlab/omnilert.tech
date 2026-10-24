import 'server-only';
import { apiOk, problem, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { createServiceContext } from '@/lib/services/context';
import { getSiteSettings, updateSiteSettings } from '@/lib/services/settings';
import { settingsUpdateSchema } from '@/lib/services/schemas';

/**
 * GET/PATCH /api/v1/admin/settings ([SEC-3], [SET-*]).
 *
 * Bearer tokens carry `settings.write`; a cookie session passes through the same
 * `requireAuth` guard, so the console and the API share one rule. Reads are
 * no-store because settings are internal.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ request, requestId }) => {
    await requireAuth({ mode: 'api', request, capability: 'settings.write' });
    const settings = await getSiteSettings(getDb().db);
    if (!settings) return problem(404, 'not_found', 'No settings row exists yet', { requestId });
    return apiOk({ settings }, { requestId });
  },
  { methods: ['GET'] },
);

export const PATCH = route(
  async ({ request, requestId }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'settings.write', scope: 'settings.write' });
    const body = await readJsonBody(request, settingsUpdateSchema, { requestId, maxBytes: 16 * 1024 });
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });
    const settings = await updateSiteSettings(context, body);
    return apiOk({ settings }, { requestId });
  },
  { methods: ['PATCH'] },
);