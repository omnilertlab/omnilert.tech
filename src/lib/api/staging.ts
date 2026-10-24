import 'server-only';
import { siteSettings } from '@/lib/db/schema';
import { hasAutoApply, requiresHumanApproval } from '@/lib/auth/rbac';
import { isProposeRequested } from '@/lib/api/dry-run';
import type { AuthActor } from '@/lib/auth/current';
import type { ServiceContext } from '@/lib/services/context';

/**
 * Decides, for one authenticated machine write, whether it may be applied
 * directly or must be staged into `pending_proposals` ([AGT-10]).
 *
 * The three switches the brief names are all handled here:
 *
 *   - `site_settings.require_human_approval = true` forces staging for every
 *     caller, including an `auto_apply` token;
 *   - `?propose=true` stages this one request even for a caller that could write;
 *   - a token without `auto_apply` always stages, which is the [ADM-18] rule that
 *     already applied to contributor roles.
 *
 * Keeping the decision in one function means no two mutating routes can disagree
 * about who is allowed to write.
 */

/** Reads the studio-wide approval switch from `site_settings` ([AGT-10]). */
export async function requireHumanApprovalSetting(context: ServiceContext): Promise<boolean> {
  const rows = await context.db.select({ flag: siteSettings.requireHumanApproval }).from(siteSettings).limit(1);
  return rows[0]?.flag === true;
}

export type WriteDecisionReason =
  | 'auto_apply'
  | 'require_human_approval'
  | 'propose_requested'
  | 'role_requires_review'
  | 'token_requires_review';

export interface WriteDecision {
  /** True when the handler should apply the change now. */
  readonly apply: boolean;
  /** True when the handler must stage a proposal instead. */
  readonly stage: boolean;
  /** Why, recorded on the proposal and echoed in the response. */
  readonly reason: WriteDecisionReason;
}

/** Pure decision, so the rule is testable without a database. */
export function decideMachineWrite(input: {
  readonly role: AuthActor['role'];
  readonly tokenScopes?: readonly string[];
  readonly isToken: boolean;
  readonly requireHumanApproval: boolean;
  readonly proposeRequested: boolean;
}): WriteDecision {
  if (input.requireHumanApproval) return { apply: false, stage: true, reason: 'require_human_approval' };
  if (input.proposeRequested) return { apply: false, stage: true, reason: 'propose_requested' };
  if (requiresHumanApproval({ role: input.role, ...(input.tokenScopes ? { tokenScopes: input.tokenScopes } : {}) })) {
    const tokenReview = input.isToken && !hasAutoApply(input.tokenScopes ?? []);
    return { apply: false, stage: true, reason: tokenReview ? 'token_requires_review' : 'role_requires_review' };
  }
  return { apply: true, stage: false, reason: 'auto_apply' };
}

/** Reads the studio switch and the request switch, then decides. */
export async function decideForRequest(
  context: ServiceContext,
  actor: AuthActor,
  request: Request,
): Promise<WriteDecision> {
  const forceApproval = await requireHumanApprovalSetting(context);
  return decideMachineWrite({
    role: actor.role,
    isToken: actor.kind === 'token',
    ...(actor.kind === 'token' ? { tokenScopes: actor.scopes } : {}),
    requireHumanApproval: forceApproval,
    proposeRequested: isProposeRequested(request),
  });
}
