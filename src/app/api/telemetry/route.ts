import 'server-only';
import { problem, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { dayKey, recordPageview } from '@/lib/pulse';
import { z } from 'zod';

/**
 * POST /api/telemetry - cookieless pageview counter ([PRIV-2]).
 *
 * No cookie, no fingerprint, no IP: the body carries a path and the rollup stores
 * a daily aggregate. Anything that looks like a script or a template injection is
 * refused, and the response is always 204 so a client cannot probe the analytics
 * state.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  path: z
    .string()
    .min(1)
    .max(200)
    .regex(/^\/[A-Za-z0-9\/._~%?=&-]*$/, 'path must be a site-relative URL'),
  projectId: z.string().min(1).max(64).optional(),
});

export const POST = route(
  async ({ request, requestId }) => {
    const body = await readJsonBody(request, bodySchema, { requestId, maxBytes: 2048 }).catch(() => null);
    if (body === null) return problem(422, 'validation_failed', 'Telemetry payload is invalid', { requestId });
    const now = Date.now();
    await recordPageview(getDb().db, {
      path: body.path,
      day: dayKey(now),
      projectId: body.projectId ?? null,
      now,
    });
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  },
  { methods: ['POST'] },
);
