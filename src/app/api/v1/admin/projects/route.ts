import 'server-only';
import { apiOk, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { createServiceContext } from '@/lib/services/context';
import { createProject, listProjects } from '@/lib/services/projects';
import { projectCreateSchema } from '@/lib/services/schemas';

/** GET/POST /api/v1/admin/projects ([PRJ-1], [SEC-3]). */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ request, requestId }) => {
    await requireAuth({ mode: 'api', request, capability: 'project.read', scope: 'project.read' });
    const rows = await listProjects(getDb().db, { includePrivate: true, includeDeleted: false });
    return apiOk({ projects: rows }, { requestId });
  },
  { methods: ['GET'] },
);

export const POST = route(
  async ({ request, requestId }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'project.write', scope: 'project.write' });
    const body = await readJsonBody(request, projectCreateSchema, { requestId });
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });
    const project = await createProject(context, body);
    return apiOk({ project }, { status: 201, requestId });
  },
  { methods: ['POST'] },
);