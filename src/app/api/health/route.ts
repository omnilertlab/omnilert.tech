import 'server-only';
import { route } from '@/lib/api/route';
import { checkHealth } from '@/lib/health';

/**
 * GET /api/health - honest build and database status ([OPS-1]).
 *
 * Reachable without a session on purpose: a monitor never has one. It reports 503
 * when the database cannot answer, and `degraded` when live traffic would run on
 * development keys.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ requestId }) => {
    const report = await checkHealth();
    return new Response(JSON.stringify({ ok: report.status !== 'down', ...report }), {
      status: report.status === 'down' ? 503 : 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, private',
        'X-Request-Id': requestId,
      },
    });
  },
  { methods: ['GET'], skipBootstrap: true },
);
