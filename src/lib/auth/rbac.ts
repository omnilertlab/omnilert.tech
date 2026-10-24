import 'server-only';
import type { UserRole } from '@/lib/db/schema';

/**
 * Role-based access control ([ADM-18]).
 *
 * Exactly five roles: owner, admin, editor, contributor, viewer. Capabilities
 * are named after the service verbs the admin surface exposes, so a route
 * handler asks "may this role update a project?" instead of inspecting a role
 * string. Contributor never holds a direct-write capability: every contributor
 * (and every scoped API token) mutation is routed to the proposals queue and
 * applied only after a human approval ([ADM-18], [ADM-9]).
 */

export const ROLES = ['owner', 'admin', 'editor', 'contributor', 'viewer'] as const;

export type Capability =
  | 'project.read'
  | 'project.write'
  | 'project.publish'
  | 'project.delete'
  | 'doc.write'
  | 'release.write'
  | 'roadmap.write'
  | 'settings.write'
  | 'token.manage'
  | 'user.manage'
  | 'audit.read'
  | 'proposal.submit'
  | 'proposal.review';

/** Ordered role ladder used for "at least this role" checks. */
const ROLE_RANK: Readonly<Record<UserRole, number>> = { owner: 5, admin: 4, editor: 3, contributor: 2, viewer: 1 };

/** Capabilities each role holds directly. */
const GRANTS: Readonly<Record<UserRole, readonly Capability[]>> = {
  owner: [
    'project.read',
    'project.write',
    'project.publish',
    'project.delete',
    'doc.write',
    'release.write',
    'roadmap.write',
    'settings.write',
    'token.manage',
    'user.manage',
    'audit.read',
    'proposal.submit',
    'proposal.review',
  ],
  admin: [
    'project.read',
    'project.write',
    'project.publish',
    'project.delete',
    'doc.write',
    'release.write',
    'roadmap.write',
    'settings.write',
    'token.manage',
    'user.manage',
    'audit.read',
    'proposal.submit',
    'proposal.review',
  ],
  editor: ['project.read', 'project.write', 'project.publish', 'doc.write', 'release.write', 'roadmap.write', 'audit.read', 'proposal.submit'],
  // Contributor is deliberately limited to reads plus submitting proposals.
  contributor: ['project.read', 'proposal.submit'],
  viewer: ['project.read'],
};

/** Capabilities that change stored state. */
export const WRITE_CAPABILITIES: readonly Capability[] = [
  'project.write',
  'project.publish',
  'project.delete',
  'doc.write',
  'release.write',
  'roadmap.write',
  'settings.write',
  'token.manage',
  'user.manage',
];

/** True when the role holds the capability directly. */
export function can(role: UserRole, capability: Capability): boolean {
  return GRANTS[role].includes(capability);
}

/** True when the role holds every listed capability. */
export function canAll(role: UserRole, capabilities: readonly Capability[]): boolean {
  return capabilities.every((capability) => can(role, capability));
}

/** True when the role holds at least one of the listed capabilities. */
export function canAny(role: UserRole, capabilities: readonly Capability[]): boolean {
  return capabilities.some((capability) => can(role, capability));
}

/** Ordered comparison: is role `a` at least as privileged as `b`? */
export function atLeast(role: UserRole, minimum: UserRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/** The capabilities a role holds, for the admin UI's permission matrix. */
export function capabilitiesFor(role: UserRole): readonly Capability[] {
  return GRANTS[role];
}

/**
 * Whether a mutation must be diverted to the proposals queue instead of being
 * applied ([ADM-18]). Contributor always goes through review; every other role
 * writes directly. A scoped API token is handled by {@link tokenRequiresReview}.
 */
export function requiresReview(role: UserRole): boolean {
  return role === 'contributor' || role === 'viewer';
}

/**
 * A scoped API token may only act within its granted scopes, and - because a
 * token is a machine actor - every write it performs is queued for human
 * approval unless the token explicitly carries `auto_apply` ([ADM-18]).
 */
export function tokenRequiresReview(scopes: readonly string[]): boolean {
  return !scopes.includes('auto_apply');
}

/**
 * Scopes that carry an explicit, recorded permission to write without review.
 *
 * `auto_apply` is the original name; `write:auto_apply` is the scoped spelling
 * the agent brief uses ([AGT-10]). Both mean the same thing, so both are honoured.
 */
export const AUTO_APPLY_SCOPES: readonly string[] = ['auto_apply', 'write:auto_apply'];

/** True when a token carries one of {@link AUTO_APPLY_SCOPES}. */
export function hasAutoApply(scopes: readonly string[]): boolean {
  return AUTO_APPLY_SCOPES.some((scope) => scopes.includes(scope));
}

/**
 * Whether a write must be staged for human review instead of applied ([AGT-10]).
 *
 * Three independent reasons, any of which is enough:
 *   1. the studio forces it (`site_settings.require_human_approval`),
 *   2. the caller asked for it (`?propose=true`),
 *   3. the actor cannot auto-apply: a contributor, or a token without
 *      `auto_apply` ([ADM-18]).
 */
export function requiresHumanApproval(input: {
  readonly forceApproval?: boolean;
  readonly requestedByCaller?: boolean;
  readonly role: UserRole;
  readonly tokenScopes?: readonly string[];
}): boolean {
  if (input.forceApproval === true) return true;
  if (input.requestedByCaller === true) return true;
  if (requiresReview(input.role)) return true;
  if (input.tokenScopes && !hasAutoApply(input.tokenScopes)) return true;
  return false;
}

/** True when every requested scope is covered by the granted scopes. */
export function scopesSatisfied(granted: readonly string[], required: readonly string[]): boolean {
  return required.every((scope) => granted.includes('*') || granted.includes(scope));
}

/** Wildcard-aware scope match for a single requirement. */
export function scopeSatisfied(granted: readonly string[], required: string): boolean {
  if (granted.includes('*')) return true;
  if (granted.includes(required)) return true;
  const [domain] = required.split(':');
  return granted.includes(domain + ':*');
}

/** The scopes a role may mint onto a token (owner/admin only manage tokens). */
export function assignableScopes(role: UserRole): readonly string[] {
  if (role === 'owner') return ['*'];
  if (role === 'admin') return ['projects:*', 'docs:*', 'releases:*', 'roadmap:*', 'read'];
  return ['read'];
}