/**
 * P4 integration proof [SEC-2], [SEC-3], [SEC-10], [ADM-18].
 *
 * Session rotation and revocation, the RBAC matrix across all five roles, API
 * token scopes, single-use recovery codes, TOTP enrolment and the
 * contributor/token proposals queue - all against a real migrated SQLite file.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { apiTokens, auditLogs, pendingProposals, sessions, users } from '@/lib/db/schema';
import { USER_ROLES, type UserRole } from '@/lib/db/schema';
import type { DbHandle } from '@/lib/db/index';
import { isEnvelope } from '@/lib/security/crypto';
import {
  createUser,
  beginTotpEnrolment,
  confirmTotpEnrolment,
  findUserByEmail,
  readTotpSecret,
  stampLogin,
  verifyLogin,
  verifySecondFactor,
} from '@/lib/auth/service';
import {
  issueSession,
  readSession,
  revokeAllSessions,
  revokeSession,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  purgeDeadSessions,
  rotateSession,
  sessionCookieAttributes,
} from '@/lib/auth/session';
import { createApiToken, readApiToken, revokeApiToken, tokenAllows } from '@/lib/auth/tokens';
import { atLeast, can, capabilitiesFor, requiresReview, scopesSatisfied, tokenRequiresReview, WRITE_CAPABILITIES } from '@/lib/auth/rbac';
import { totpAt } from '@/lib/auth/totp';
import {
  approveProposal,
  classifyMutation,
  hasProposalApplier,
  listProposals,
  NoProposalApplierError,
  rejectProposal,
  submitProposal,
} from '@/lib/services/proposals';
import { createProject, getProjectById } from '@/lib/services/projects';
import { createHarness, projectInput, type Harness } from './service-harness';

const SECRET = 'test-session-secret-value-that-is-long-enough';
const MASTER_KEY = '4d'.repeat(32);
const SECRETS = { sessionSecret: SECRET, masterKeyHex: MASTER_KEY };

const HOOK_TIMEOUT_MS = 120_000;
let handle: DbHandle;
// Creating a migrated temp database costs hundreds of milliseconds and more on a
// loaded Windows disk; the default 10s hook budget is far too tight and a
// timed-out hook leaves the previous harness in place, which cascades.

let harness: Harness;

beforeEach(async () => {
  harness = await createHarness();
  handle = harness.handle;
}, HOOK_TIMEOUT_MS);

afterEach(() => {
  harness.close();
});

async function makeUser(role: UserRole, password = 'p4ssw0rd-' + role): Promise<string> {
  const user = await createUser(handle.db, { email: role + '@studio.test', displayName: role, role, password });
  return user.id;
}

describe('SEC-2: session lifecycle', () => {
  it('issues an opaque token and stores only its HMAC', async () => {
    const userId = await makeUser('owner');
    const issued = await issueSession(handle.db, userId, { secret: SECRET });
    expect(issued.token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const rows = await handle.db.select().from(sessions).where(eq(sessions.id, issued.sessionId));
    expect(rows[0]?.tokenHash).not.toBe(issued.token);
    expect(rows[0]?.tokenHash).toHaveLength(64);
    expect(rows[0]?.csrfToken).toBe(issued.csrfToken);
    expect(rows[0]?.expiresAt).toBe(issued.expiresAt);
  });

  it('sets HttpOnly + SameSite=Lax cookies, Secure only on https', () => {
    expect(sessionCookieAttributes(false)).toMatchObject({ httpOnly: true, sameSite: 'Lax', secure: false, path: '/' });
    expect(sessionCookieAttributes(true).secure).toBe(true);
    expect(SESSION_COOKIE).toBe('foundry_session');
    expect(sessionCookieAttributes(true).maxAge).toBe(SESSION_TTL_SECONDS);
  });

  it('resolves a valid token to an identity and rejects garbage', async () => {
    const userId = await makeUser('editor');
    const issued = await issueSession(handle.db, userId, { secret: SECRET });
    const identity = await readSession(handle.db, issued.token, { secret: SECRET });
    expect(identity).toMatchObject({ userId, role: 'editor', email: 'editor@studio.test' });
    expect(await readSession(handle.db, 'nope', { secret: SECRET })).toBeNull();
    expect(await readSession(handle.db, issued.token, { secret: 'wrong-secret' })).toBeNull();
  });

  it('refuses an expired session and one belonging to a disabled user', async () => {
    const userId = await makeUser('viewer');
    const issued = await issueSession(handle.db, userId, { secret: SECRET, ttlSeconds: 1, now: harness.context.clock });
    harness.setNow(harness.context.clock().getTime() + 5_000);
    expect(await readSession(handle.db, issued.token, { secret: SECRET, now: harness.context.clock })).toBeNull();

    const second = await issueSession(handle.db, userId, { secret: SECRET });
    expect(await readSession(handle.db, second.token, { secret: SECRET })).not.toBeNull();
    await handle.db.update(users).set({ disabledAt: Date.now() }).where(eq(users.id, userId));
    expect(await readSession(handle.db, second.token, { secret: SECRET })).toBeNull();
  });

  it('rotates on demand and invalidates the presented token', async () => {
    const userId = await makeUser('admin');
    const first = await issueSession(handle.db, userId, { secret: SECRET });
    const rotated = await rotateSession(handle.db, { sessionId: first.sessionId, userId }, { secret: SECRET });
    expect(rotated.token).not.toBe(first.token);
    expect(await readSession(handle.db, first.token, { secret: SECRET })).toBeNull();
    expect(await readSession(handle.db, rotated.token, { secret: SECRET })).not.toBeNull();
  });

  it('revokes one session, then all sessions for a user', async () => {
    const userId = await makeUser('owner');
    const one = await issueSession(handle.db, userId, { secret: SECRET });
    const two = await issueSession(handle.db, userId, { secret: SECRET });
    expect(await revokeSession(handle.db, one.sessionId)).toBe(true);
    expect(await revokeSession(handle.db, one.sessionId)).toBe(false);
    expect(await readSession(handle.db, one.token, { secret: SECRET })).toBeNull();
    expect(await readSession(handle.db, two.token, { secret: SECRET })).not.toBeNull();
    expect(await revokeAllSessions(handle.db, userId)).toBe(1);
    expect(await readSession(handle.db, two.token, { secret: SECRET })).toBeNull();
  });

  it('purges dead session rows without touching live ones', async () => {
    const userId = await makeUser('viewer');
    const live = await issueSession(handle.db, userId, { secret: SECRET });
    const dead = await issueSession(handle.db, userId, { secret: SECRET });
    await revokeSession(handle.db, dead.sessionId);
    harness.setNow(harness.context.clock().getTime() + 2 * 86_400_000);
    await purgeDeadSessions(handle.db, harness.context.clock, 0);
    const remaining = await handle.db.select().from(sessions);
    expect(remaining.map((row) => row.id)).toContain(live.sessionId);
  });
});

describe('SEC-2: password login', () => {
  it('accepts the right password and refuses the wrong one', async () => {
    await makeUser('owner', 'correct-horse-battery');
    const ok = await verifyLogin(handle.db, 'owner@studio.test', 'correct-horse-battery');
    expect(ok.status).toBe('ok');
    const bad = await verifyLogin(handle.db, 'owner@studio.test', 'wrong-password');
    expect(bad.status).toBe('invalid');
  });

  it('answers identically for an unknown account (no enumeration)', async () => {
    const missing = await verifyLogin(handle.db, 'ghost@studio.test', 'whatever-password');
    expect(missing.status).toBe('invalid');
  });

  it('reports totp_required when the second factor is enrolled', async () => {
    const user = await createUser(handle.db, { email: 'mfa@studio.test', role: 'admin', password: 'mfa-password-1' });
    const enrolment = await beginTotpEnrolment(handle.db, user, SECRETS, 'Atelier Foundry');
    const code = totpAt(enrolment.secret, harness.context.clock().getTime());
    const refreshed = (await findUserByEmail(handle.db, 'mfa@studio.test'))!;
    expect(await confirmTotpEnrolment(handle.db, refreshed, SECRETS, code, harness.context.clock)).toBe(true);
    const outcome = await verifyLogin(handle.db, 'mfa@studio.test', 'mfa-password-1');
    expect(outcome.status).toBe('totp_required');
  });

  it('refuses a disabled account and stamps lastLoginAt on success', async () => {
    const user = await createUser(handle.db, { email: 'gone@studio.test', role: 'editor', password: 'disabled-pass-1' });
    await handle.db.update(users).set({ disabledAt: 1 }).where(eq(users.id, user.id));
    expect((await verifyLogin(handle.db, 'gone@studio.test', 'disabled-pass-1')).status).toBe('disabled');

    const live = await createUser(handle.db, { email: 'live@studio.test', role: 'editor', password: 'live-password-1' });
    await stampLogin(handle.db, live.id, harness.context.clock);
    const row = await findUserByEmail(handle.db, 'live@studio.test');
    expect(row?.lastLoginAt).toBe(harness.context.clock().getTime());
  });

  it('never stores the plaintext password', async () => {
    await makeUser('admin', 'plaintext-check-1');
    const row = await findUserByEmail(handle.db, 'admin@studio.test');
    expect(row?.passwordHash).not.toContain('plaintext-check-1');
    expect(row?.passwordHash?.startsWith('pbkdf2-sha512$210000$')).toBe(true);
  });
});

describe('SEC-7/SEC-2: TOTP secrets are encrypted at rest', () => {
  it('stores an AES-256-GCM envelope, never the base32 secret', async () => {
    const user = await createUser(handle.db, { email: 'enrol@studio.test', role: 'owner' });
    const enrolment = await beginTotpEnrolment(handle.db, user, SECRETS, 'Atelier Foundry');
    const row = (await findUserByEmail(handle.db, 'enrol@studio.test'))!;
    expect(isEnvelope(row.totpSecretCiphertext ?? '')).toBe(true);
    expect(row.totpSecretCiphertext).not.toContain(enrolment.secret);
    expect(readTotpSecret(row, SECRETS)).toBe(enrolment.secret);
  });

  it('fails to decrypt under the wrong master key (tamper evidence)', async () => {
    const user = await createUser(handle.db, { email: 'tamper@studio.test', role: 'owner' });
    await beginTotpEnrolment(handle.db, user, SECRETS, 'Atelier Foundry');
    const row = (await findUserByEmail(handle.db, 'tamper@studio.test'))!;
    expect(() => readTotpSecret(row, { ...SECRETS, masterKeyHex: 'aa'.repeat(32) })).toThrow();
  });

  it('keeps TOTP disabled until the first code is confirmed', async () => {
    const user = await createUser(handle.db, { email: 'pending@studio.test', role: 'owner' });
    await beginTotpEnrolment(handle.db, user, SECRETS, 'Atelier Foundry');
    const row = (await findUserByEmail(handle.db, 'pending@studio.test'))!;
    expect(row.totpEnabled).toBe(false);
    expect(await confirmTotpEnrolment(handle.db, row, SECRETS, '000000', harness.context.clock)).toBe(false);
  });

  it('issues eight recovery codes, each usable exactly once', async () => {
    const user = await createUser(handle.db, { email: 'recover@studio.test', role: 'owner', password: 'recover-pass-1' });
    const enrolment = await beginTotpEnrolment(handle.db, user, SECRETS, 'Atelier Foundry');
    expect(enrolment.recoveryCodes).toHaveLength(8);
    const secret = enrolment.secret;
    const code = totpAt(secret, harness.context.clock().getTime());
    await confirmTotpEnrolment(handle.db, (await findUserByEmail(handle.db, 'recover@studio.test'))!, SECRETS, code, harness.context.clock);

    const recovery = enrolment.recoveryCodes[0]!;
    const fresh = (await findUserByEmail(handle.db, 'recover@studio.test'))!;
    expect(await verifySecondFactor(handle.db, fresh, SECRETS, recovery, harness.context.clock)).toBe('ok');
    const afterUse = (await findUserByEmail(handle.db, 'recover@studio.test'))!;
    expect(await verifySecondFactor(handle.db, afterUse, SECRETS, recovery, harness.context.clock)).toBe('invalid');
    const stillThere = (await findUserByEmail(handle.db, 'recover@studio.test'))!;
    expect(await verifySecondFactor(handle.db, stillThere, SECRETS, enrolment.recoveryCodes[1]!, harness.context.clock)).toBe('ok');
  });

  it('accepts a live TOTP code and rejects a stale one', async () => {
    const user = await createUser(handle.db, { email: 'codes@studio.test', role: 'admin' });
    const enrolment = await beginTotpEnrolment(handle.db, user, SECRETS, 'Atelier Foundry');
    const secret = enrolment.secret;
    const now = harness.context.clock().getTime();
    await confirmTotpEnrolment(handle.db, (await findUserByEmail(handle.db, 'codes@studio.test'))!, SECRETS, totpAt(secret, now), harness.context.clock);
    const enrolled = (await findUserByEmail(handle.db, 'codes@studio.test'))!;
    expect(enrolled.totpEnabled).toBe(true);
    expect(await verifySecondFactor(handle.db, enrolled, SECRETS, totpAt(secret, now + 5_000), harness.context.clock)).toBe('ok');
    expect(await verifySecondFactor(handle.db, enrolled, SECRETS, totpAt(secret, now - 300_000), harness.context.clock)).toBe('invalid');
  });
});

describe('ADM-18: the RBAC matrix over five roles', () => {
  it('has exactly the five roles the brief names', () => {
    expect([...USER_ROLES]).toEqual(['owner', 'admin', 'editor', 'contributor', 'viewer']);
  });

  it('grants owner everything and viewer only reads', () => {
    for (const capability of WRITE_CAPABILITIES) expect(can('owner', capability)).toBe(true);
    expect(can('viewer', 'project.read')).toBe(true);
    for (const capability of WRITE_CAPABILITIES) expect(can('viewer', capability)).toBe(false);
    expect(can('viewer', 'proposal.submit')).toBe(false);
  });

  it('lets editor write and publish content but not settings, tokens or users', () => {
    expect(can('editor', 'project.write')).toBe(true);
    expect(can('editor', 'project.publish')).toBe(true);
    expect(can('editor', 'doc.write')).toBe(true);
    expect(can('editor', 'release.write')).toBe(true);
    expect(can('editor', 'roadmap.write')).toBe(true);
    expect(can('editor', 'settings.write')).toBe(false);
    expect(can('editor', 'token.manage')).toBe(false);
    expect(can('editor', 'user.manage')).toBe(false);
    expect(can('editor', 'project.delete')).toBe(false);
  });

  it('gives contributor reads plus proposal submission and no direct writes', () => {
    expect(can('contributor', 'project.read')).toBe(true);
    expect(can('contributor', 'proposal.submit')).toBe(true);
    for (const capability of WRITE_CAPABILITIES) expect(can('contributor', capability)).toBe(false);
    expect(can('contributor', 'proposal.review')).toBe(false);
  });

  it('reserves settings/user management for owner and admin only', () => {
    for (const role of USER_ROLES) {
      const expected = role === 'owner' || role === 'admin';
      expect(can(role, 'settings.write')).toBe(expected);
      expect(can(role, 'user.manage')).toBe(expected);
      expect(can(role, 'token.manage')).toBe(expected);
    }
    expect(can('admin', 'user.manage')).toBe(true);
    expect(can('owner', 'user.manage')).toBe(true);
  });

  it('models the ordered ladder for requireRole style checks', () => {
    expect(atLeast('owner', 'admin')).toBe(true);
    expect(atLeast('admin', 'editor')).toBe(true);
    expect(atLeast('editor', 'contributor')).toBe(true);
    expect(atLeast('contributor', 'viewer')).toBe(true);
    expect(atLeast('viewer', 'editor')).toBe(false);
    expect(atLeast('contributor', 'admin')).toBe(false);
  });

  it('routes contributor and viewer mutations to review, others direct', () => {
    expect(requiresReview('contributor')).toBe(true);
    expect(requiresReview('viewer')).toBe(true);
    expect(requiresReview('editor')).toBe(false);
    expect(requiresReview('admin')).toBe(false);
    expect(requiresReview('owner')).toBe(false);
  });

  it('exposes a stable capability list per role for the admin UI', () => {
    expect(capabilitiesFor('owner').length).toBeGreaterThan(capabilitiesFor('admin').length - 1);
    expect(capabilitiesFor('contributor')).toEqual(['project.read', 'proposal.submit']);
    expect(capabilitiesFor('viewer')).toEqual(['project.read']);
  });
});

describe('SEC-10/ADM-18: API tokens and scopes', () => {
  it('stores only a hash and a readable prefix', async () => {
    const userId = await makeUser('owner');
    const created = await createApiToken(handle.db, SECRET, { userId, name: 'ci', scopes: ['projects:read'] });
    const rows = await handle.db.select().from(sessions);
    expect(rows).toHaveLength(0); // tokens are not sessions
    const identity = await readApiToken(handle.db, SECRET, created.token);
    expect(identity).toMatchObject({ userId, role: 'owner' });
    expect(identity!.scopes).toEqual(['projects:read']);
    expect(created.token.startsWith('fnd_')).toBe(true);
  });

  it('[ADM-16] records the project allow-list and per-token rate limit it was created with', async () => {
    const userId = await makeUser('owner');
    const scoped = await createApiToken(handle.db, SECRET, {
      userId,
      name: 'scoped',
      scopes: ['projects:read'],
      allowedProjectIds: ['prj_a', 'prj_b'],
      rateLimitPerMinute: 15,
    });
    const rows = await handle.db.select().from(apiTokens).where(eq(apiTokens.id, scoped.id));
    expect(JSON.parse(String(rows[0]!.allowedProjectIdsJson))).toEqual(['prj_a', 'prj_b']);
    expect(rows[0]!.rateLimitPerMinute).toBe(15);

    // The defaults stay unchanged for every caller that does not ask: an
    // unrestricted token and the documented 60 requests per minute.
    const plain = await createApiToken(handle.db, SECRET, { userId, name: 'plain', scopes: ['projects:read'] });
    const plainRows = await handle.db.select().from(apiTokens).where(eq(apiTokens.id, plain.id));
    expect(JSON.parse(String(plainRows[0]!.allowedProjectIdsJson))).toEqual([]);
    expect(plainRows[0]!.rateLimitPerMinute).toBe(60);
  });

  it('requires review unless the token carries auto_apply', async () => {
    const userId = await makeUser('admin');
    const machine = await createApiToken(handle.db, SECRET, { userId, name: 'agent', scopes: ['projects:write'] });
    const auto = await createApiToken(handle.db, SECRET, { userId, name: 'trusted', scopes: ['projects:write', 'auto_apply'] });
    expect((await readApiToken(handle.db, SECRET, machine.token))!.requiresReview).toBe(true);
    expect((await readApiToken(handle.db, SECRET, auto.token))!.requiresReview).toBe(false);
    expect(tokenRequiresReview(['read'])).toBe(true);
  });

  it('enforces scopes with wildcard support', () => {
    expect(tokenAllows(['projects:read'], ['projects:read'])).toBe(true);
    expect(tokenAllows(['projects:read'], ['projects:write'])).toBe(false);
    expect(tokenAllows(['projects:*'], ['projects:write'])).toBe(true);
    expect(tokenAllows(['*'], ['anything:at:all'])).toBe(true);
    expect(scopesSatisfied([], ['read'])).toBe(false);
  });

  it('refuses a revoked or expired token', async () => {
    const userId = await makeUser('owner');
    const created = await createApiToken(handle.db, SECRET, { userId, name: 'short', scopes: ['read'], expiresAt: harness.context.clock().getTime() + 1000 }, harness.context.clock);
    expect(await readApiToken(handle.db, SECRET, created.token, harness.context.clock)).not.toBeNull();
    expect(await revokeApiToken(handle.db, created.id)).toBe(true);
    expect(await readApiToken(handle.db, SECRET, created.token)).toBeNull();

    const expiring = await createApiToken(handle.db, SECRET, { userId, name: 'old', scopes: ['read'], expiresAt: harness.context.clock().getTime() + 1000 }, harness.context.clock);
    harness.setNow(harness.context.clock().getTime() + 5_000);
    expect(await readApiToken(handle.db, SECRET, expiring.token, harness.context.clock)).toBeNull();
  });

  it('rejects a token that is not in the fnd_ namespace', async () => {
    expect(await readApiToken(handle.db, SECRET, 'sk_live_whatever')).toBeNull();
  });
});

describe('ADM-18: the proposals queue', () => {
  let projectId: string;

  beforeEach(async () => {
    const project = await createProject(harness.context, projectInput({ slug: 'proposal-project', status: 'live' }));
    projectId = project.id;
  });

  it('queues a contributor mutation instead of applying it', async () => {
    const result = await classifyMutation(
      harness.context,
      {
        entityType: 'project',
        entityId: projectId,
        action: 'update',
        before: { name: 'Test Project' },
        proposed: { tagline: 'contributor suggestion' },
        actor: { role: 'contributor', label: 'contributor@studio.test' },
      },
      'project.write',
    );
    expect(result.appliedDirectly).toBe(false);
    const queued = await listProposals(handle.db, { status: 'pending' });
    expect(queued).toHaveLength(1);
    expect(queued[0]?.origin).toBe('contributor');
    const project = await getProjectById(handle.db, projectId);
    expect(project?.tagline).toBe('A project used by the service tests');
  });

  it('applies an editor mutation directly with no proposal', async () => {
    const result = await classifyMutation(
      harness.context,
      { entityType: 'project', entityId: projectId, action: 'update', proposed: { tagline: 'editor tweak' }, actor: { role: 'editor', label: 'editor@studio.test' } },
      'project.write',
    );
    expect(result.appliedDirectly).toBe(true);
    expect(await listProposals(handle.db)).toHaveLength(0);
  });

  it('forces even an owner token through review without auto_apply', async () => {
    const result = await classifyMutation(
      harness.context,
      {
        entityType: 'project',
        entityId: projectId,
        action: 'update',
        proposed: { tagline: 'agent tweak' },
        actor: { role: 'owner', label: 'agent', tokenScopes: ['projects:write'] },
      },
      'project.write',
    );
    expect(result.appliedDirectly).toBe(false);
    expect((await listProposals(handle.db))[0]?.origin).toBe('token');
  });

  it('approves a proposal and actually mutates the target entity', async () => {
    const submission = await submitProposal(harness.context, {
      entityType: 'project',
      entityId: projectId,
      action: 'update',
      before: { tagline: 'A project used by the service tests' },
      proposed: { tagline: 'approved tagline' },
      actor: { role: 'contributor', label: 'contributor@studio.test' },
    });
    const reviewed = await approveProposal(harness.context, {
      proposalId: submission,
      reviewerLabel: 'owner@studio.test',
      reviewerRole: 'owner',
      note: 'looks good',
    });
    expect(reviewed).toEqual({ status: 'approved', applied: true });
    // The entity changed, not just the proposal row.
    expect((await getProjectById(handle.db, projectId))?.tagline).toBe('approved tagline');
    const audits = await handle.db.select().from(auditLogs).where(eq(auditLogs.action, 'proposal.approve'));
    expect(audits).toHaveLength(1);
    // And the owning service verb recorded its own revision snapshot.
    const revisions = await handle.db.select().from((await import('@/lib/db/schema')).projectRevisions).where(eq((await import('@/lib/db/schema')).projectRevisions.projectId, projectId));
    expect(revisions.length).toBeGreaterThanOrEqual(2);
  });

  it('dispatches through the registered applier for a non-update verb', async () => {
    const submission = await submitProposal(harness.context, {
      entityType: 'project',
      entityId: projectId,
      action: 'set_featured',
      proposed: { featured: true },
      actor: { role: 'contributor', label: 'contributor@studio.test' },
    });
    expect(hasProposalApplier('project', 'set_featured')).toBe(true);
    await approveProposal(harness.context, { proposalId: submission, reviewerLabel: 'owner@studio.test', reviewerRole: 'owner' });
    expect((await getProjectById(handle.db, projectId))?.featured).toBe(true);
  });

  it('refuses to approve when no applier is registered and leaves the row pending', async () => {
    const submission = await submitProposal(harness.context, {
      entityType: 'mystery_entity',
      entityId: projectId,
      action: 'do_something',
      proposed: { anything: true },
      actor: { role: 'contributor', label: 'contributor@studio.test' },
    });
    expect(hasProposalApplier('mystery_entity', 'do_something')).toBe(false);
    await expect(
      approveProposal(harness.context, { proposalId: submission, reviewerLabel: 'owner@studio.test', reviewerRole: 'owner' }),
    ).rejects.toThrow(NoProposalApplierError);
    const row = await handle.db.select().from(pendingProposals).where(eq(pendingProposals.id, submission));
    expect(row[0]?.status).toBe('pending');
    expect((await getProjectById(handle.db, projectId))?.tagline).toBe('A project used by the service tests');
  });

  it('rejects a proposal without applying it, and refuses a second review', async () => {
    const submission = await submitProposal(harness.context, {
      entityType: 'project',
      entityId: projectId,
      action: 'update',
      proposed: { tagline: 'never applied' },
      actor: { role: 'contributor', label: 'contributor@studio.test' },
    });
    const rejected = await rejectProposal(harness.context, { proposalId: submission, reviewerLabel: 'owner@studio.test', reviewerRole: 'owner', note: 'no' });
    expect(rejected).toEqual({ status: 'rejected', applied: false });
    expect((await getProjectById(handle.db, projectId))?.tagline).toBe('A project used by the service tests');
    await expect(rejectProposal(harness.context, { proposalId: submission, reviewerLabel: 'owner@studio.test', reviewerRole: 'owner' })).rejects.toThrow();
  });

  it('refuses review from a role without proposal.review', async () => {
    const submission = await submitProposal(harness.context, {
      entityType: 'project',
      entityId: projectId,
      action: 'update',
      proposed: { tagline: 'x' },
      actor: { role: 'contributor', label: 'c' },
    });
    await expect(approveProposal(harness.context, { proposalId: submission, reviewerLabel: 'editor', reviewerRole: 'editor' })).rejects.toThrow();
    const rows = await handle.db.select().from(pendingProposals).where(and(eq(pendingProposals.id, submission), eq(pendingProposals.status, 'pending')));
    expect(rows).toHaveLength(1);
  });

  it('leaves the proposal pending when the approved apply throws', async () => {
    const submission = await submitProposal(harness.context, {
      entityType: 'project',
      entityId: projectId,
      action: 'update',
      proposed: { tagline: 'boom' },
      actor: { role: 'contributor', label: 'c' },
    });
    await expect(
      approveProposal(harness.context, {
        proposalId: submission,
        reviewerLabel: 'owner@studio.test',
        reviewerRole: 'owner',
        apply: async () => {
          throw new Error('apply failed');
        },
      }),
    ).rejects.toThrow('apply failed');
    const row = await handle.db.select().from(pendingProposals).where(eq(pendingProposals.id, submission));
    expect(row[0]?.status).toBe('pending');
  });
});

describe('SEC-3: requireAuth() is the single guard', () => {
  it('exposes the brief-named guard delegating to the capability helpers', async () => {
    const current = await import('@/lib/auth/current');
    expect(typeof current.requireAuth).toBe('function');
    expect(typeof current.getCurrentSession).toBe('function');
    expect(typeof current.requireCapability).toBe('function');
    // Errors are typed so the API layer can map them to status codes.
    expect(new current.ForbiddenError('x').status).toBe(403);
    expect(new current.UnauthenticatedError().status).toBe(401);
    expect(new current.MissingScopeError('proposals:review').scope).toBe('proposals:review');
    expect(new current.MissingScopeError('proposals:review')).toBeInstanceOf(current.ForbiddenError);
  });
});

describe('SEC-9: IDOR and capability boundary enforcement', () => {
  it('blocks actors without write capability from mutating projects or approving proposals', async () => {
    const { can } = await import('@/lib/auth/rbac');
    expect(can('viewer', 'project.write')).toBe(false);
    expect(can('viewer', 'proposal.review')).toBe(false);
    expect(can('contributor', 'proposal.review')).toBe(false);
    expect(can('editor', 'proposal.review')).toBe(false);
    expect(can('admin', 'proposal.review')).toBe(true);
    expect(can('owner', 'proposal.review')).toBe(true);
  });
});
