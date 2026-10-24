import 'server-only';
import { apiOk, problem, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { dryRunResponse, isDryRun } from '@/lib/api/dry-run';
import { actorKeyFor, idempotencyKeyOf, withIdempotency } from '@/lib/api/idempotency';
import { decideForRequest } from '@/lib/api/staging';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { submitProposal } from '@/lib/services/proposals';
import { archiveProject, getProjectById, updateProject } from '@/lib/services/projects';
import { projectUpdateSchema } from '@/lib/services/schemas';
import { createServiceContext } from '@/lib/services/context';

/**
 * GET/PATCH/DELETE /api/v1/admin/projects/{id} ([PRJ-2], [AGT-9], [AGT-10]).
 *
 * PATCH is the write an agent retries most often, so it carries the full
 * [AGT-10] contract: `?dryRun=true` writes nothing, `Idempotency-Key` replays the
 * first response instead of writing twice, and `?propose=true` (or a token
 * without `auto_apply`, or the studio-wide switch) stages the change into
 * `pending_proposals` and answers `202 Accepted`.
 */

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
  { methods: ['GET', 'PATCH', 'DELETE'] },
);

export const PATCH = route(
  async ({ request, requestId, params }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'project.write', scope: 'project.write' });
    const projectId = params.id ?? '';
    const rawBody = await request.clone().text();
    const actorKey = actorKeyFor({ kind: actor.kind, userId: actor.userId }, actor.token?.tokenId ?? null);
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });

    return withIdempotency(
      getDb().db,
      { request, actorKey, rawBody, requestId, clock: context.clock },
      async () => {
        const body = await readJsonBody(request, projectUpdateSchema, { requestId });
        const existing = await getProjectById(context.db, projectId, { includeDeleted: false });
        if (!existing) return problem(404, 'not_found', 'No project with that id', { requestId });

        if (isDryRun(request)) {
          return dryRunResponse(
            {
              wouldApply: 'project.update',
              projectId,
              before: { name: existing.name, tagline: existing.tagline, status: existing.status },
              after: { ...patchPreview(body) },
              effects: [
                'update one row in projects',
                'write one revision snapshot',
                'append one audit entry (project.update)',
              ],
            },
            { requestId },
          );
        }

        const decision = await decideForRequest(context, actor, request);
        if (decision.stage) {
          const proposalId = await submitProposal(context, {
            entityType: 'project',
            entityId: projectId,
            action: 'update',
            before: existing,
            proposed: body,
            actor: { role: actor.role, label: actor.label, ...(actor.kind === 'token' ? { tokenScopes: actor.scopes } : {}) },
            origin: actor.kind === 'token' ? 'token' : 'agent',
            apiTokenId: actor.token?.tokenId ?? null,
            idempotencyKey: idempotencyKeyOf(request),
          });
          return apiOk(
            { proposalId, status: 'pending', staged: true, reason: decision.reason },
            { status: 202, requestId, headers: { Location: '/api/v1/admin/proposals/' + proposalId } },
          );
        }

        const project = await updateProject(context, projectId, body);
        return apiOk({ project, staged: false, reason: decision.reason }, { requestId });
      },
    );
  },
  { methods: ['GET', 'PATCH', 'DELETE'] },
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
  { methods: ['GET', 'PATCH', 'DELETE'] },
);

/** Only the fields a dry run echoes back, so the preview cannot leak the row. */
function patchPreview(body: Record<string, unknown>): Record<string, unknown> {
  const preview: Record<string, unknown> = {};
  for (const key of Object.keys(body)) {
    if (body[key] !== undefined) preview[key] = body[key];
  }
  return preview;
}