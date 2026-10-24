import 'server-only';
import { apiOk, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { dryRunResponse, isDryRun } from '@/lib/api/dry-run';
import { actorKeyFor, idempotencyKeyOf, withIdempotency } from '@/lib/api/idempotency';
import { decideForRequest } from '@/lib/api/staging';
import { getDb } from '@/lib/db';
import { requireAuth } from '@/lib/auth/current';
import { submitProposal } from '@/lib/services/proposals';
import { createProject, listProjects } from '@/lib/services/projects';
import { projectCreateSchema } from '@/lib/services/schemas';
import { createServiceContext } from '@/lib/services/context';

/**
 * Agent admin REST API: project collection ([AGT-9], [AGT-10], [AGT-11]).
 *
 * One route, three behaviours a machine client can rely on:
 *
 *   - `?dryRun=true` answers 200 with the payload the write WOULD produce and
 *     writes nothing at all;
 *   - `Idempotency-Key` makes a retry safe: the first response is replayed with
 *     `Idempotent-Replay: true` instead of creating a second project;
 *   - `?propose=true` (or `site_settings.require_human_approval`, or a token
 *     without `auto_apply`) stages the write into `pending_proposals` and answers
 *     `202 Accepted` with the proposal id, applying nothing until a human
 *     approves it ([ADM-18]).
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route(
  async ({ request, requestId }) => {
    await requireAuth({ mode: 'api', request, capability: 'project.read', scope: 'project.read' });
    const rows = await listProjects(getDb().db, { includePrivate: true, includeDeleted: false });
    return apiOk({ projects: rows }, { requestId });
  },
  { methods: ['GET', 'POST'] },
);

export const POST = route(
  async ({ request, requestId }) => {
    const actor = await requireAuth({ mode: 'api', request, capability: 'project.write', scope: 'project.write' });
    const rawBody = await request.clone().text();
    const actorKey = actorKeyFor({ kind: actor.kind, userId: actor.userId }, actor.token?.tokenId ?? null);
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
    });

    return withIdempotency(
      getDb().db,
      { request, actorKey, rawBody, requestId, clock: context.clock },
      async () => {
        const body = await readJsonBody(request, projectCreateSchema, { requestId });

        if (isDryRun(request)) {
          return dryRunResponse(
            {
              wouldApply: 'project.create',
              project: { slug: body.slug, name: body.name, status: body.status, visibility: body.visibility },
              effects: [
                'insert one row into projects',
                'write one revision snapshot',
                'append one audit entry (project.create)',
              ],
            },
            { requestId },
          );
        }

        const decision = await decideForRequest(context, actor, request);
        if (decision.stage) {
          const proposalId = await submitProposal(context, {
            entityType: 'project',
            action: 'create',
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

        const project = await createProject(context, body);
        return apiOk({ project, staged: false, reason: decision.reason }, { status: 201, requestId });
      },
    );
  },
  { methods: ['GET', 'POST'] },
);