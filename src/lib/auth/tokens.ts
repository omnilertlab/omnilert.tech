import 'server-only';
import { and, eq, isNull } from 'drizzle-orm';
import type { DbExecutor } from '@/lib/db';
import { apiTokens, pendingProposals, users } from '@/lib/db/schema';
import type { UserRole } from '@/lib/db/schema';
import { constantTimeEqual, hmacSha256, randomToken } from '@/lib/security/crypto';
import { systemClock, type Clock } from '@/lib/types';
import type { ServiceContext } from '@/lib/services/context';
import { scopeSatisfied, tokenRequiresReview } from '@/lib/auth/rbac';

/**
 * API tokens for agents and automations ([SEC-2], [SEC-10], [ADM-18]).
 *
 * A token is shown to its creator exactly once; only `HMAC-SHA256(SESSION_SECRET,
 * token)` is stored, alongside a short readable prefix for the admin list. A
 * token carries an explicit scope list and acts as a machine actor: unless it
 * holds the `auto_apply` scope, every write it attempts is diverted to the
 * proposals queue for human approval ([ADM-18]).
 */

export const TOKEN_PREFIX_LENGTH = 12;

export interface IssuedApiToken {
  readonly id: string;
  /** Plaintext, returned once and never persisted. */
  readonly token: string;
  readonly prefix: string;
  readonly scopes: readonly string[];
  readonly expiresAt: number | null;
}

export function hashApiToken(secret: string, token: string): string {
  return hmacSha256(token, secret);
}

/** Prefix shown in the admin UI so an operator can identify a token. */
export function tokenPrefix(token: string): string {
  return token.slice(0, TOKEN_PREFIX_LENGTH);
}

export interface CreateTokenInput {
  readonly userId: string;
  readonly name: string;
  readonly scopes?: readonly string[];
  readonly expiresAt?: number | null;
  /** Project ids this token may touch; empty means every project ([AGT-9]). */
  readonly allowedProjectIds?: readonly string[];
  /** Per-minute request ceiling for this token ([ADM-16]). */
  readonly rateLimitPerMinute?: number;
}

/** Mint a token. Requires the caller to have already checked `token.manage`. */
export async function createApiToken(
  db: DbExecutor,
  secret: string,
  input: CreateTokenInput,
  now: Clock = systemClock,
): Promise<IssuedApiToken> {
  const nowMs = now().getTime();
  const token = 'fnd_' + randomToken(32);
  const scopes = input.scopes && input.scopes.length > 0 ? [...input.scopes] : ['read'];
  const id = 'tok_' + nowMs.toString(36) + '_' + randomToken(6);
  await db.insert(apiTokens).values({
    id,
    userId: input.userId,
    name: input.name,
    tokenPrefix: tokenPrefix(token),
    tokenHash: hashApiToken(secret, token),
    scopesJson: JSON.stringify(scopes),
    allowedProjectIdsJson: JSON.stringify(input.allowedProjectIds ?? []),
    rateLimitPerMinute: input.rateLimitPerMinute ?? 60,
    lastUsedAt: null,
    expiresAt: input.expiresAt ?? null,
    revokedAt: null,
    createdAt: nowMs,
  });
  return { id, token, prefix: tokenPrefix(token), scopes, expiresAt: input.expiresAt ?? null };
}

export interface TokenIdentity {
  readonly tokenId: string;
  readonly userId: string;
  readonly role: UserRole;
  readonly scopes: readonly string[];
  readonly requiresReview: boolean;
}

function parseScopes(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string');
  } catch {
    return [];
  }
}

/** Resolve a presented bearer token, or null when unknown/revoked/expired. */
export async function readApiToken(
  db: DbExecutor,
  secret: string,
  token: string,
  now: Clock = systemClock,
): Promise<TokenIdentity | null> {
  if (!token.startsWith('fnd_')) return null;
  const nowMs = now().getTime();
  const rows = await db
    .select({
      tokenId: apiTokens.id,
      tokenHash: apiTokens.tokenHash,
      scopesJson: apiTokens.scopesJson,
      expiresAt: apiTokens.expiresAt,
      revokedAt: apiTokens.revokedAt,
      userId: apiTokens.userId,
      role: users.role,
    })
    .from(apiTokens)
    .leftJoin(users, eq(users.id, apiTokens.userId))
    .where(and(eq(apiTokens.tokenHash, hashApiToken(secret, token)), isNull(apiTokens.revokedAt)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.expiresAt !== null && row.expiresAt <= nowMs) return null;
  // Constant-time re-check so a hash collision or a corrupted index cannot
  // short-circuit the comparison ([SEC-10]).
  if (!constantTimeEqual(row.tokenHash, hashApiToken(secret, token))) return null;
  const scopes = parseScopes(row.scopesJson);
  await db.update(apiTokens).set({ lastUsedAt: nowMs }).where(eq(apiTokens.id, row.tokenId));
  return {
    tokenId: row.tokenId,
    userId: row.userId ?? '',
    role: row.role ?? 'viewer',
    scopes,
    requiresReview: tokenRequiresReview(scopes),
  };
}

/** Revoke a token. Idempotent. */
export async function revokeApiToken(db: DbExecutor, tokenId: string, now: Clock = systemClock): Promise<boolean> {
  const result = await db.update(apiTokens).set({ revokedAt: now().getTime() }).where(and(eq(apiTokens.id, tokenId), isNull(apiTokens.revokedAt)));
  return Number(result.rowsAffected ?? 0) > 0;
}

/** Does this token cover the scopes an operation requires? */
export function tokenAllows(scopes: readonly string[], required: readonly string[]): boolean {
  return required.every((scope) => scopeSatisfied(scopes, scope));
}

export interface ProposalSubmission {
  readonly entityType: string;
  readonly entityId?: string;
  readonly projectId?: string | null;
  readonly action: string;
  readonly before?: unknown;
  readonly proposed: unknown;
  readonly origin: 'agent' | 'contributor' | 'token';
  readonly actorLabel: string;
  readonly apiTokenId?: string | null;
}

/**
 * Queue a mutation for human review instead of applying it ([ADM-18]).
 *
 * Accepts a service context or a bare executor, so token-only callers (which
 * have no clock-bearing context) can use it too.
 */
export async function submitProposal(
  dbOrContext: DbExecutor | ServiceContext,
  submission: ProposalSubmission,
  now: Clock = systemClock,
): Promise<string> {
  const db: DbExecutor =
    typeof (dbOrContext as ServiceContext).db === 'object' ? (dbOrContext as ServiceContext).db : (dbOrContext as DbExecutor);
  const nowMs = now().getTime();
  const id = 'prp_' + nowMs.toString(36) + '_' + randomToken(6);
  await db.insert(pendingProposals).values({
    id,
    projectId: submission.projectId ?? null,
    entityType: submission.entityType,
    entityId: submission.entityId ?? '',
    action: submission.action,
    beforeJson: JSON.stringify(submission.before ?? {}),
    proposedJson: JSON.stringify(submission.proposed),
    status: 'pending',
    origin: submission.origin,
    actorLabel: submission.actorLabel,
    apiTokenId: submission.apiTokenId ?? null,
    reviewedBy: null,
    reviewNote: '',
    reviewedAt: null,
    createdAt: nowMs,
  });
  return id;
}
