import 'server-only';
import { apiOk, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { createServiceContext } from '@/lib/services/context';
import { runCopilot } from '@/lib/ai/run';
import { COPILOT_JOBS, type CopilotJob } from '@/lib/ai/prompts';
import { z } from 'zod';

/**
 * POST /api/v1/admin/ai/copilot ([AI-1], [AI-6]).
 *
 * The route is thin on purpose: budget refusal, cache, repair and fallback all
 * live in `runCopilot`, so the CLI runner and this endpoint cannot disagree about
 * what a copilot run costs or when it is refused (429 `ai_budget_exceeded`).
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  job: z.enum(COPILOT_JOBS),
  input: z.unknown(),
  projectId: z.string().min(1).max(64).optional(),
});

export const POST = route(
  async ({ request, requestId }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'project.write', scope: 'trigger:ai' });
    const body = await readJsonBody(request, bodySchema, { requestId, maxBytes: 32 * 1024 });
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });
    const result = await runCopilot(context, {
      job: body.job as CopilotJob,
      input: body.input,
      ...(body.projectId === undefined ? {} : { projectId: body.projectId }),
    });
    return apiOk({ result }, { requestId });
  },
  { methods: ['POST'] },
);