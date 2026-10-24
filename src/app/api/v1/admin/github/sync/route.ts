import 'server-only';
import { apiOk, problem, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { createServiceContext } from '@/lib/services/context';
import { getProjectById } from '@/lib/services/projects';
import { syncProjectFromGithub } from '@/lib/github/sync';
import { z } from 'zod';

/**
 * POST /api/v1/admin/github/sync ([GH-3]).
 *
 * Locks are honoured by `syncProjectFromGithub`: a field the owner edited by hand
 * is reported as locked and left alone rather than overwritten.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ projectId: z.string().min(1).max(64) });

export const POST = route(
  async ({ request, requestId }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'project.write', scope: 'trigger:sync' });
    const body = await readJsonBody(request, bodySchema, { requestId, maxBytes: 4096 });
    const db = getDb().db;
    const project = await getProjectById(db, body.projectId, { includeDeleted: false });
    if (!project) return problem(404, 'not_found', 'No project with that id', { requestId });
    const context = createServiceContext(db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });
    const token = getConfig().raw.GITHUB_TOKEN ?? undefined;
    const result = await syncProjectFromGithub(context, { projectId: body.projectId, ...(token === undefined ? {} : { token }) });
    return apiOk({ ...result }, { requestId });
  },
  { methods: ['POST'] },
);
