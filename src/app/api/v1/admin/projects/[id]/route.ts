import 'server-only';
import { apiOk, problem, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { createServiceContext } from '@/lib/services/context';
import { archiveProject, getProjectById, updateProject } from '@/lib/services/projects';
import { projectUpdateSchema } from '@/lib/services/schemas';

/** GET/PATCH/DELETE /api/v1/admin/projects/{id} ([PRJ-2], [SEC-3]). */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ request, requestId, params }) => {
    await requireAuth({ mode: 'api', request, capability: 'project.read', scope: 'project.read' });
    const id = params.id ?? '';
    const project = await getProjectById(getDb().db, id, { includeDeleted: false });
    if (!project) return problem(404, 'not_found', 'No project with that id', { requestId });
    return apiOk({ project }, { requestId });
  },
  { methods: ['GET'] },
);

export const PATCH = route(
  async ({ request, requestId, params }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'project.write', scope: 'project.write' });
    const body = await readJsonBody(request, projectUpdateSchema, { requestId });
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });
    const project = await updateProject(context, params.id ?? '', body);
    return apiOk({ project }, { requestId });
  },
  { methods: ['PATCH'] },
);

export const DELETE = route(
  async ({ request, requestId, params }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'project.delete', scope: 'project.delete' });
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });
    const project = await archiveProject(context, params.id ?? '');
    return apiOk({ archived: true, project }, { requestId });
  },
  { methods: ['DELETE'] },
);