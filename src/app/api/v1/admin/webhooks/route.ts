import 'server-only';
import { apiOk, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { createId } from '@/lib/ids';
import { listWebhooks, upsertWebhook } from '@/lib/webhooks/outbound';
import { z } from 'zod';

/**
 * GET/POST /api/v1/admin/webhooks ([WHK-3], [SEC-3]).
 *
 * The signing secret is sealed with the master key before it is stored and is
 * never returned: the list shows the endpoint, its events and its health only.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(120),
  url: z.string().url().max(2048),
  events: z.array(z.string().min(1).max(64)).min(1).max(32),
  secret: z.string().min(16).max(256).optional(),
  isActive: z.boolean().optional(),
});

export const GET = route(
  async ({ request, requestId }) => {
    await requireAuth({ mode: 'api', request, capability: 'settings.write', scope: 'settings.write' });
    const rows = await listWebhooks(getDb().db);
    const webhooks = rows.map((row) => {
      let events: string[] = [];
      try {
        const parsed: unknown = JSON.parse(row.eventsJson);
        events = Array.isArray(parsed) ? parsed.map((entry) => String(entry)) : [];
      } catch {
        events = [];
      }
      return {
        id: row.id,
        name: row.name,
        url: row.url,
        events,
        isActive: row.isActive,
        failureCount: row.failureCount,
        lastStatus: row.lastStatus,
        lastDeliveryAt: row.lastDeliveryAt,
      };
    });
    return apiOk({ webhooks }, { requestId });
  },
  { methods: ['GET'] },
);

export const POST = route(
  async ({ request, requestId }) => {
    await requireAuth({ mode: 'api', request, capability: 'settings.write', scope: 'settings.write' });
    const body = await readJsonBody(request, bodySchema, { requestId, maxBytes: 8192 });
    const now = Date.now();
    const id = body.id ?? createId(now);
    await upsertWebhook(getDb().db, {
      id,
      name: body.name,
      url: body.url,
      events: body.events,
      masterKeyHex: getConfig().security.masterKeyHex,
      now,
      ...(body.secret === undefined ? {} : { secret: body.secret }),
    });
    return apiOk({ id, created: body.id === undefined }, { status: body.id === undefined ? 201 : 200, requestId });
  },
  { methods: ['POST'] },
);