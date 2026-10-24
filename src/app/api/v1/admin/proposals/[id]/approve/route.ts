import 'server-only';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { checkCsrf } from '@/lib/auth/csrf';
import { jsonError, jsonOk } from '@/lib/auth/http';
import { ForbiddenError, MissingScopeError, requireAuth, UnauthenticatedError } from '@/lib/auth/current';
import { createServiceContext } from '@/lib/services/context';
import { approveProposal, NoProposalApplierError } from '@/lib/services/proposals';
import { ServiceError } from '@/lib/services/errors';
import { ensureBootstrap } from '@/lib/db/bootstrap';

/**
 * POST /api/v1/admin/proposals/[id]/approve - human review of a queued
 * mutation ([ADM-18], [ADM-9]).
 *
 * Authenticated either by the session cookie (CSRF-checked, role-checked) or by a
 * bearer `fnd_` API token, whose scopes are enforced by the same
 * `requireAuth()` guard the admin routes use ([SEC-3]). Approving re-runs the
 * owning service verb inside the decision transaction, so the entity really
 * changes; a proposal is never marked approved without being applied.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  readonly params: Promise<{ id: string }>;
}

const bodySchema = z.object({ note: z.string().max(2000).optional() }).strict();

export async function POST(request: Request, { params }: RouteContext): Promise<Response> {
  await ensureBootstrap();
  const db = getDb().db;
  const config = getConfig();

  // A bearer token authenticates the request on its own; a cookie request must
  // also pass the CSRF policy ([SEC-4]).
  const bearer = request.headers.get('authorization') !== null;
  if (!bearer) {
    const csrf = checkCsrf({ method: 'POST', headers: request.headers });
    if (!csrf.ok) return jsonError(403, 'csrf_failed', { reason: csrf.reason });
  }

  let actor;
  try {
    actor = await requireAuth({
      mode: 'api',
      request,
      capability: 'proposal.review',
      ...(bearer ? { scope: 'proposals:review' } : {}),
    });
  } catch (error) {
    if (error instanceof UnauthenticatedError) return jsonError(401, 'unauthenticated');
    if (error instanceof MissingScopeError) return jsonError(403, 'insufficient_scope', { scope: error.scope });
    if (error instanceof ForbiddenError) return jsonError(403, 'forbidden');
    throw error;
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return jsonError(400, 'invalid_body');

  const { id } = await params;
  const context = createServiceContext(db, {
    clock: () => new Date(),
    actor: { type: actor.kind === 'token' ? 'api_token' : 'user', id: actor.userId, label: actor.label },
  });

  try {
    const result = await approveProposal(context, {
      proposalId: id,
      reviewerLabel: actor.label,
      reviewerRole: actor.role,
      ...(parsed.data.note ? { note: parsed.data.note } : {}),
    });
    return jsonOk({ ok: true, status: result.status, applied: result.applied });
  } catch (error) {
    if (error instanceof NoProposalApplierError) {
      return jsonError(409, 'no_applier', { entityType: error.entityType, action: error.action });
    }
    if (error instanceof ServiceError) {
      const status = error.code === 'not_found' ? 404 : error.code === 'validation' ? 400 : 409;
      return jsonError(status, error.code, { reason: error.message });
    }
    if (error instanceof ForbiddenError) return jsonError(403, 'forbidden');
    throw error;
  }
}