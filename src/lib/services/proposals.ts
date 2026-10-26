import 'server-only';
import { and, desc, eq } from 'drizzle-orm';
import type { DbExecutor } from '@/lib/db';
import { pendingProposals } from '@/lib/db/schema';
import type { PendingProposalRow } from '@/lib/db/schema';
import type { UserRole } from '@/lib/db/schema';
import { can, requiresReview, tokenRequiresReview } from '@/lib/auth/rbac';
import type { Capability } from '@/lib/auth/rbac';
import { conflict, notFound, validationError } from '@/lib/services/errors';
import { recordAudit } from '@/lib/services/audit';
import type { ServiceContext } from '@/lib/services/context';
import { nowMs, withDb } from '@/lib/services/context';
import { withTransaction } from '@/lib/db';
import {
  changeSlug,
  createProject,
  restoreProject,
  setFeatured,
  setStatus,
  setVisibility,
  softDeleteProject,
  updateProject,
} from '@/lib/services/projects';
import type { ProjectStatus, ProjectVisibility } from '@/lib/db/schema';

/**
 * Human-in-the-loop proposals queue ([ADM-18], [ADM-9]).
 *
 * Contributor mutations and machine-token mutations never apply directly: they
 * are stored as a proposal carrying the before-snapshot and the proposed patch,
 * then applied by an approver whose role holds the underlying capability. Approval
 * and rejection are audited, and an approved proposal is applied through the same
 * service verb it proposed, so no path bypasses the revision/audit invariants.
 */

export const PROPOSAL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export interface ProposalActor {
  readonly role: UserRole;
  readonly label: string;
  /** Scopes of the API token that submitted, when the origin is a token. */
  readonly tokenScopes?: readonly string[];
}

export interface SubmitInput {
  readonly entityType: string;
  readonly entityId?: string;
  readonly action: string;
  readonly before?: unknown;
  readonly proposed: unknown;
  readonly actor: ProposalActor;
  readonly origin?: 'agent' | 'contributor' | 'token';
  readonly apiTokenId?: string | null;
  /** Replay key of the request that staged this proposal ([AGT-10]). */
  readonly idempotencyKey?: string | null;
}

export interface SubmitResult {
  /** True when the change applied directly (the actor could write). */
  readonly appliedDirectly: boolean;
  readonly proposalId: string | null;
}

/**
 * Route a mutation: apply-worthy actors get `appliedDirectly: false` and a
 * proposal id; roles that may write skip the queue. The caller decides what
 * "apply" means; this function only records the decision.
 */
export async function classifyMutation(
  context: ServiceContext,
  input: SubmitInput,
  capability: Capability,
): Promise<SubmitResult> {
  const tokenReview = input.actor.tokenScopes ? tokenRequiresReview(input.actor.tokenScopes) : false;
  const queued = requiresReview(input.actor.role) || tokenReview || !can(input.actor.role, capability);
  if (!queued) return { appliedDirectly: true, proposalId: null };
  const id = await submitProposal(context, input);
  return { appliedDirectly: false, proposalId: id };
}

/** Insert a pending proposal inside the caller's transaction. */
export async function submitProposal(context: ServiceContext, input: SubmitInput): Promise<string> {
  const now = nowMs(context);
  const id = 'prp_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  const origin = input.origin ?? (input.actor.tokenScopes ? 'token' : input.actor.role === 'contributor' ? 'contributor' : 'agent');
  await context.db.insert(pendingProposals).values({
    id,
    projectId: typeof (input.before as { projectId?: unknown } | undefined)?.projectId === 'string' ? ((input.before as { projectId: string }).projectId) : null,
    entityType: input.entityType,
    entityId: input.entityId ?? '',
    action: input.action,
    beforeJson: JSON.stringify(input.before ?? {}),
    proposedJson: JSON.stringify(input.proposed ?? {}),
    status: 'pending',
    origin,
    actorLabel: input.actor.label,
    apiTokenId: input.apiTokenId ?? null,
    reviewedBy: null,
    reviewNote: '',
    reviewedAt: null,
    idempotencyKey: input.idempotencyKey ?? null,
    createdAt: now,
  });
  return id;
}

/** The proposal staged by an earlier request with the same replay key, or null ([AGT-10]). */
export async function findProposalByIdempotencyKey(db: DbExecutor, idempotencyKey: string): Promise<PendingProposalRow | null> {
  const rows = await db.select().from(pendingProposals).where(eq(pendingProposals.idempotencyKey, idempotencyKey)).limit(1);
  return rows[0] ?? null;
}

/** List proposals, newest first, optionally filtered by status. */
export async function listProposals(db: DbExecutor, options: { status?: ProposalStatus; limit?: number } = {}): Promise<PendingProposalRow[]> {
  const limit = options.limit ?? 50;
  const query = db.select().from(pendingProposals);
  const rows = options.status
    ? await query.where(eq(pendingProposals.status, options.status)).orderBy(desc(pendingProposals.createdAt)).limit(limit)
    : await query.orderBy(desc(pendingProposals.createdAt)).limit(limit);
  return rows;
}

/** Read one proposal. */
export async function getProposal(db: DbExecutor, id: string): Promise<PendingProposalRow | null> {
  const rows = await db.select().from(pendingProposals).where(eq(pendingProposals.id, id)).limit(1);
  return rows[0] ?? null;
}

/** Parse the stored before/proposed JSON, tolerating corruption. */
export function parseProposalJson(row: PendingProposalRow): { before: unknown; proposed: unknown } {
  const safe = (raw: string): unknown => {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  };
  return { before: safe(row.beforeJson), proposed: safe(row.proposedJson) };
}

export interface ReviewInput {
  readonly proposalId: string;
  /** Identity of the human (or system) reviewer, stored verbatim on the row. */
  readonly reviewerLabel: string;
  readonly reviewerRole: UserRole;
  readonly note?: string;
  /**
   * Escape hatch: an explicit applier runs INSIDE the approval transaction. The
   * product path does not need it - approval dispatches through PROPOSAL_APPLIERS
   * - so it exists only for call sites that must compose a bespoke apply and for
   * the tests that prove transaction rollback.
   */
  readonly apply?: (proposal: PendingProposalRow, context: ServiceContext) => Promise<void>;
}

export interface ReviewResult {
  readonly status: 'approved' | 'rejected';
  readonly applied: boolean;
}

/** Raised when no service verb is registered for an entity/action pair. */
export class NoProposalApplierError extends Error {
  readonly code = 'no_proposal_applier';
  readonly entityType: string;
  readonly action: string;

  constructor(entityType: string, action: string) {
    super('no applier registered for ' + entityType + '.' + action + '; the proposal stays pending');
    this.name = 'NoProposalApplierError';
    this.entityType = entityType;
    this.action = action;
  }
}

/**
 * A registered applier re-runs the owning service verb for a queued proposal.
 *
 * It is called with a context already bound to the approval transaction, so the
 * entity mutation, the revision snapshot and the audit row land together.
 */
export type ProposalApplier = (proposal: PendingProposalRow, context: ServiceContext, payload: Record<string, unknown>) => Promise<void>;

const appliers = new Map<string, ProposalApplier>();

function applierKey(entityType: string, action: string): string {
  return entityType + '.' + action;
}

/**
 * Register the applier for one entity/action pair. Keys are
 * `<entityType>.<action>` and later registrations replace earlier ones, which is
 * what the module-level registrations below and the tests rely on.
 */
export function registerProposalApplier(entityType: string, action: string, applier: ProposalApplier): void {
  appliers.set(applierKey(entityType, action), applier);
}

/** True when an approval can be applied for this entity/action pair. */
export function hasProposalApplier(entityType: string, action: string): boolean {
  return appliers.has(applierKey(entityType, action));
}

/** The registered applier, or null. */
export function getProposalApplier(entityType: string, action: string): ProposalApplier | null {
  return appliers.get(applierKey(entityType, action)) ?? null;
}

/**
 * Reject a proposal. Requires `proposal.review`; the decision and note are
 * recorded inside one transaction together with the audit row.
 */
export async function rejectProposal(context: ServiceContext, input: ReviewInput): Promise<ReviewResult> {
  if (!can(input.reviewerRole, 'proposal.review')) throw validationError('role ' + input.reviewerRole + ' cannot review proposals');
  const proposal = await getProposal(context.db, input.proposalId);
  if (!proposal) throw notFound('proposal', input.proposalId);
  if (proposal.status !== 'pending') throw conflict('proposal ' + input.proposalId + ' is already ' + proposal.status);
  const now = nowMs(context);
  await withTransaction(context.db, async (tx) => {
    const rejectedRow = await tx
      .update(pendingProposals)
      .set({ status: 'rejected', reviewedBy: input.reviewerLabel, reviewNote: input.note ?? '', reviewedAt: now })
      .where(and(eq(pendingProposals.id, input.proposalId), eq(pendingProposals.status, 'pending')));
    // A decision that matched no pending row changed nothing, so reporting it as
    // rejected would leave the proposal in the queue while the history said
    // otherwise. The same guard approveProposal applies ([ADM-9]).
    if (Number((rejectedRow as unknown as { rowsAffected?: number }).rowsAffected ?? 1) === 0) {
      throw conflict('proposal ' + input.proposalId + ' was reviewed by someone else');
    }
    await recordAudit(tx, context, {
      action: 'proposal.reject',
      entityType: proposal.entityType,
      entityId: proposal.entityId,
      before: { status: 'pending' },
      after: { status: 'rejected', note: input.note ?? '' },
    });
  });
  return { status: 'rejected', applied: false };
}

/**
 * Approve a proposal: re-run the owning service verb, then mark it approved.
 *
 * Both happen in ONE transaction, so a failing verb rolls the approval back and
 * leaves the row `pending` - a proposal is never marked approved without having
 * changed the entity it targets ([ADM-9], [ADM-18]).
 */
export async function approveProposal(context: ServiceContext, input: ReviewInput): Promise<ReviewResult> {
  if (!can(input.reviewerRole, 'proposal.review')) throw validationError('role ' + input.reviewerRole + ' cannot review proposals');
  const proposal = await getProposal(context.db, input.proposalId);
  if (!proposal) throw notFound('proposal', input.proposalId);
  if (proposal.status !== 'pending') throw conflict('proposal ' + input.proposalId + ' is already ' + proposal.status);

  const applier = input.apply ?? getProposalApplier(proposal.entityType, proposal.action);
  if (!applier) throw new NoProposalApplierError(proposal.entityType, proposal.action);
  const payload = parseProposalJson(proposal).proposed as Record<string, unknown>;

  const now = nowMs(context);
  await withTransaction(context.db, async (tx) => {
    // The applier receives a context bound to the transaction, so the applied
    // change and the approval commit or roll back together.
    const staged: ServiceContext = withDb(context, tx);
    await applier(proposal, staged, payload);
    const flipped = await tx
      .update(pendingProposals)
      .set({ status: 'approved', reviewedBy: input.reviewerLabel, reviewNote: input.note ?? '', reviewedAt: now })
      .where(and(eq(pendingProposals.id, input.proposalId), eq(pendingProposals.status, 'pending')));
    // Guard against a concurrent reviewer flipping the row first: if the update
    // touched nothing the entity change must not survive either.
    const touched = (flipped as unknown as { rowsAffected?: number }).rowsAffected;
    if (typeof touched === 'number' && touched === 0) {
      throw conflict('proposal ' + input.proposalId + ' was reviewed by someone else');
    }
    await recordAudit(tx, context, {
      action: 'proposal.approve',
      entityType: proposal.entityType,
      entityId: proposal.entityId,
      before: { status: 'pending' },
      after: { status: 'approved', note: input.note ?? '', applied: true },
    });
  });
  return { status: 'approved', applied: true };
}

/*
 * Built-in appliers: one per entity/action pair the product can queue. Each one
 * calls the real service verb, so the revision snapshot and audit row for the
 * entity are produced exactly as they would be for a direct editor write.
 */

registerProposalApplier('project', 'create', async (_proposal, context, payload) => {
  // A staged creation carries the full create payload; the applier mints the
  // project exactly as a direct POST would, so revisions and audit match.
  await createProject(context, payload);
});

registerProposalApplier('project', 'update', async (proposal, context, payload) => {
  await updateProject(context, proposal.entityId, payload);
});

registerProposalApplier('project', 'change_slug', async (proposal, context, payload) => {
  const slug = typeof payload.slug === 'string' ? payload.slug : null;
  if (!slug) throw validationError('change_slug proposal requires a slug');
  await changeSlug(context, proposal.entityId, slug);
});

registerProposalApplier('project', 'set_status', async (proposal, context, payload) => {
  const status = payload.status;
  if (typeof status !== 'string') throw validationError('set_status proposal requires a status');
  await setStatus(context, proposal.entityId, status as ProjectStatus);
});

registerProposalApplier('project', 'set_visibility', async (proposal, context, payload) => {
  const visibility = payload.visibility;
  if (typeof visibility !== 'string') throw validationError('set_visibility proposal requires a visibility');
  await setVisibility(context, proposal.entityId, visibility as ProjectVisibility);
});

registerProposalApplier('project', 'set_featured', async (proposal, context, payload) => {
  await setFeatured(context, proposal.entityId, payload.featured === true);
});

registerProposalApplier('project', 'delete', async (proposal, context) => {
  await softDeleteProject(context, proposal.entityId);
});

registerProposalApplier('project', 'restore', async (proposal, context) => {
  await restoreProject(context, proposal.entityId);
});