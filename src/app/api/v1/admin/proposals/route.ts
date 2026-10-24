import 'server-only';
import { apiOk } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { listProposals, PROPOSAL_STATUSES, type ProposalStatus } from '@/lib/services/proposals';
import { z } from 'zod';

/** GET /api/v1/admin/proposals ([AGT-8], [SEC-3]). */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const querySchema = z.object({
  status: z.enum(PROPOSAL_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const GET = route(
  async ({ request, requestId }) => {
    await requireAuth({ mode: 'api', request, capability: 'proposal.review', scope: 'proposals/review' });
    const url = new URL(request.url);
    const parsed = querySchema.parse({
      status: url.searchParams.get('status') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });
    const proposals = await listProposals(getDb().db, {
      limit: parsed.limit,
      ...(parsed.status === undefined ? {} : { status: parsed.status as ProposalStatus }),
    });
    return apiOk({ proposals }, { requestId });
  },
  { methods: ['GET'] },
);