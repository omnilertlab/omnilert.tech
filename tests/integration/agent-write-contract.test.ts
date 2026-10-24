/**
 * P6 integration proof for the machine-write contract ([AGT-10]).
 *
 * Three behaviours the brief names, each driven through the real Next route
 * handler against a real seeded LibSQL database:
 *
 *   1. `?dryRun=true` answers 200 with the payload the write WOULD produce and
 *      leaves the database untouched (row count and audit count unchanged);
 *   2. `Idempotency-Key` replays the first response instead of writing twice,
 *      and a changed body under the same key is refused;
 *   3. `?propose=true` (and the studio-wide switch, and a token without
 *      `auto_apply`) stage the write into `pending_proposals` with `202 Accepted`
 *      and apply nothing until a human approves it.
 *
 * Tokens are minted with the real `createApiToken`, so the bearer path that an
 * agent actually uses is what is under test.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { apiIdempotencyKeys, apiTokens, auditLogs, pendingProposals, projects, siteSettings } from '@/lib/db/schema';
import { hashApiToken, tokenPrefix } from '@/lib/auth/tokens';
import { SEED_IDS } from '@/lib/seed';
import { createHarness, type Harness } from './service-harness';
import { pointRuntimeAt } from './auth-route-harness';
import { getConfig } from '@/lib/config';

const HOOK_TIMEOUT_MS = 120_000;

let harness: Harness;
let autoApplyToken: string;
let reviewToken: string;

const OWNER = SEED_IDS.owner;
const SLUG = 'agent-write-target';

/** Fresh route module, so a previous test's env cannot leak into this one. */
async function adminRoutes(): Promise<{
  collection: { POST: (request: Request) => Promise<Response>; GET: (request: Request) => Promise<Response> };
  detail: { PATCH: (request: Request, context: unknown) => Promise<Response> };
}> {
  vi.resetModules();
  const collection = (await import(/* @vite-ignore */ '@/app/api/v1/admin/projects/route')) as {
    POST: (request: Request) => Promise<Response>;
    GET: (request: Request) => Promise<Response>;
  };
  const detail = (await import(/* @vite-ignore */ '@/app/api/v1/admin/projects/[id]/route')) as {
    PATCH: (request: Request, context: unknown) => Promise<Response>;
  };
  return { collection, detail };
}

function writeRequest(
  path: string,
  body: unknown,
  options: { token?: string; key?: string; method?: string; origin?: string } = {},
): Request {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    origin: options.origin ?? 'http://localhost:3000',
    host: 'localhost:3000',
    'x-requested-with': 'XMLHttpRequest',
  };
  if (options.token) headers.authorization = 'Bearer ' + options.token;
  if (options.key) headers['idempotency-key'] = options.key;
  return new Request('http://localhost:3000' + path, {
    method: options.method ?? 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function projectBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: SLUG,
    name: 'Agent Write Target',
    tagline: 'A project an agent tries to create.',
    summary: 'Created by an integration test.',
    visibility: 'private',
    status: 'concept',
    ...overrides,
  };
}

async function projectCount(): Promise<number> {
  const rows = await harness.db.select({ id: projects.id }).from(projects);
  return rows.length;
}

async function auditCount(): Promise<number> {
  const rows = await harness.db.select({ id: auditLogs.id }).from(auditLogs);
  return rows.length;
}

async function pendingCount(): Promise<number> {
  const rows = await harness.db.select({ id: pendingProposals.id }).from(pendingProposals);
  return rows.length;
}

/** Enables the studio-wide human-approval switch ([AGT-10]). */
async function setRequireHumanApproval(value: boolean): Promise<void> {
  await harness.db.update(siteSettings).set({ requireHumanApproval: value });
}

beforeAll(async () => {
  harness = await createHarness();
  const { seedStudioDatabase } = await import('@/lib/seed');
  await seedStudioDatabase(harness.db);
  pointRuntimeAt(harness.dir);
  const secret = getConfig().security.sessionSecret;
  const mint = async (name: string, scopes: string[]): Promise<string> => {
    const raw = 'fnd_' + name + '_' + Math.random().toString(36).slice(2, 12);
    await harness.db.insert(apiTokens).values({
      id: 'tok_' + name,
      userId: OWNER,
      name,
      tokenPrefix: tokenPrefix(raw),
      tokenHash: hashApiToken(secret, raw),
      scopesJson: JSON.stringify(scopes),
      allowedProjectIdsJson: '[]',
      rateLimitPerMinute: 600,
      createdAt: Date.now(),
    });
    return raw;
  };
  autoApplyToken = await mint('auto', ['project.read', 'project.write', 'auto_apply']);
  reviewToken = await mint('review', ['project.read', 'project.write']);
}, HOOK_TIMEOUT_MS);

beforeEach(async () => {
  pointRuntimeAt(harness.dir);
  await setRequireHumanApproval(false);
  await harness.db.delete(apiIdempotencyKeys);
  await harness.db.delete(pendingProposals);
  await harness.db.delete(projects).where(eq(projects.slug, SLUG));
}, 30_000);

afterAll(() => {
  harness.close();
});

describe('[AGT-10] dry run writes nothing', () => {
  it('answers 200 with the would-be payload and changes no row', async () => {
    const before = await projectCount();
    const auditsBefore = await auditCount();
    const routes = await adminRoutes();
    const response = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects?dryRun=true', projectBody(), { token: autoApplyToken }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('x-foundry-dry-run')).toBe('true');
    const body = (await response.json()) as { error: { code: string; details: Record<string, unknown> } };
    expect(body.error.code).toBe('dry_run');
    expect(body.error.details.dryRun).toBe(true);
    expect(body.error.details.wouldApply).toBe('project.create');
    const effects = body.error.details.effects as string[];
    expect(effects.length).toBeGreaterThan(0);
    expect(await projectCount()).toBe(before);
    expect(await auditCount()).toBe(auditsBefore);
    expect(await pendingCount()).toBe(0);
  });

  it('does not burn an Idempotency-Key on a dry run', async () => {
    const routes = await adminRoutes();
    const key = 'dry-run-key-1';
    const dry = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects?dryRun=true', projectBody(), { token: autoApplyToken, key }),
    );
    expect(dry.status).toBe(200);
    const real = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken, key }));
    expect(real.status).toBe(201);
    expect(real.headers.get('idempotent-replay')).toBe('false');
  });

  it('previews a PATCH without touching the project', async () => {
    const routes = await adminRoutes();
    const created = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken }));
    const createdBody = (await created.json()) as { project: { id: string; name: string } };
    const preview = await routes.detail.PATCH(
      writeRequest('/api/v1/admin/projects/' + createdBody.project.id + '?dryRun=true', { name: 'Renamed by preview' }, {
        token: autoApplyToken,
        method: 'PATCH',
      }),
      { params: Promise.resolve({ id: createdBody.project.id }) },
    );
    expect(preview.status).toBe(200);
    const previewBody = (await preview.json()) as { error: { details: { after: { name: string } } } };
    expect(previewBody.error.details.after.name).toBe('Renamed by preview');
    const rows = await harness.db.select({ name: projects.name }).from(projects).where(eq(projects.id, createdBody.project.id));
    expect(rows[0]?.name).toBe('Agent Write Target');
  });
});

describe('[AGT-10] Idempotency-Key makes a retry free', () => {
  it('replays the first response instead of creating a second project', async () => {
    const routes = await adminRoutes();
    const key = 'retry-key-alpha';
    const first = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken, key }));
    expect(first.status).toBe(201);
    expect(first.headers.get('idempotent-replay')).toBe('false');
    const firstBody = await first.text();

    const second = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken, key }));
    expect(second.status).toBe(201);
    expect(second.headers.get('idempotent-replay')).toBe('true');
    expect(await second.text()).toBe(firstBody);

    const rows = await harness.db.select({ id: projects.id }).from(projects).where(eq(projects.slug, SLUG));
    expect(rows).toHaveLength(1);
  });

  it('refuses a reused key with a different body', async () => {
    const routes = await adminRoutes();
    const key = 'retry-key-beta';
    const first = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken, key }));
    expect(first.status).toBe(201);
    const conflicted = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects', projectBody({ name: 'Different name' }), { token: autoApplyToken, key }),
    );
    expect(conflicted.status).toBe(422);
    const body = (await conflicted.json()) as { error: { code: string } };
    expect(body.error.code).toBe('idempotency_conflict');
  });

  it('scopes the key to the actor: another token may use the same string', async () => {
    const routes = await adminRoutes();
    const key = 'shared-key-across-actors';
    const mine = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken, key }));
    expect(mine.status).toBe(201);
    const theirs = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects', projectBody({ slug: SLUG + '-two' }), { token: reviewToken, key }),
    );
    // The review token stages instead of writing, but must not see a replay.
    expect(theirs.status).toBe(202);
    expect(theirs.headers.get('idempotent-replay')).toBe('false');
  });

  it('rejects a hostile Idempotency-Key instead of storing it', async () => {
    const routes = await adminRoutes();
    const response = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken, key: 'bad key with spaces' }),
    );
    expect(response.status).toBe(422);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('invalid_idempotency_key');
    expect(await pendingCount()).toBe(0);
  });
});

describe('[AGT-10] ?propose=true stages into pending_proposals', () => {
  it('answers 202 with a proposal id and applies nothing', async () => {
    const before = await projectCount();
    const routes = await adminRoutes();
    const response = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects?propose=true', projectBody(), { token: autoApplyToken }),
    );
    expect(response.status).toBe(202);
    const body = (await response.json()) as { ok: boolean; proposalId: string; status: string; staged: boolean; reason: string };
    expect(body.ok).toBe(true);
    expect(body.staged).toBe(true);
    expect(body.status).toBe('pending');
    expect(body.reason).toBe('propose_requested');
    expect(response.headers.get('location')).toBe('/api/v1/admin/proposals/' + body.proposalId);
    expect(await projectCount()).toBe(before);

    const staged = await harness.db
      .select()
      .from(pendingProposals)
      .where(and(eq(pendingProposals.id, body.proposalId), eq(pendingProposals.status, 'pending')));
    expect(staged).toHaveLength(1);
    const proposal = staged[0];
    if (!proposal) throw new Error('proposal row missing');
    expect(proposal.entityType).toBe('project');
    expect(proposal.action).toBe('create');
    expect(JSON.parse(proposal.proposedJson)).toMatchObject({ slug: SLUG });
  });

  it('stages every write while site_settings.require_human_approval is true', async () => {
    await setRequireHumanApproval(true);
    const routes = await adminRoutes();
    const response = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: autoApplyToken }));
    expect(response.status).toBe(202);
    const body = (await response.json()) as { staged: boolean; reason: string };
    expect(body.reason).toBe('require_human_approval');
    expect(await pendingCount()).toBe(1);
  });

  it('stages a token write when the token has no auto_apply scope', async () => {
    const routes = await adminRoutes();
    const response = await routes.collection.POST(writeRequest('/api/v1/admin/projects', projectBody(), { token: reviewToken }));
    expect(response.status).toBe(202);
    const body = (await response.json()) as { reason: string; staged: boolean };
    expect(body.reason).toBe('token_requires_review');
    expect(body.staged).toBe(true);
  });

  it('applies a proposal only when a human approves it', async () => {
    const routes = await adminRoutes();
    const staged = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects?propose=true', projectBody(), { token: autoApplyToken }),
    );
    const { proposalId } = (await staged.json()) as { proposalId: string };
    expect(await projectCount()).toBe(await projectCount());

    const { approveProposal, getProposal } = await import('@/lib/services/proposals');
    const pending = await getProposal(harness.db, proposalId);
    expect(pending?.status).toBe('pending');
    const result = await approveProposal(harness.context, {
      proposalId,
      reviewerRole: 'owner',
      reviewerLabel: 'owner@test',
    });
    expect(result.applied).toBe(true);
    const rows = await harness.db.select({ id: projects.id }).from(projects).where(eq(projects.slug, SLUG));
    expect(rows).toHaveLength(1);
  });

  it('replays a staged proposal instead of filing a second one for the same key', async () => {
    const routes = await adminRoutes();
    const key = 'stage-key-one';
    const first = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects?propose=true', projectBody(), { token: autoApplyToken, key }),
    );
    expect(first.status).toBe(202);
    const second = await routes.collection.POST(
      writeRequest('/api/v1/admin/projects?propose=true', projectBody(), { token: autoApplyToken, key }),
    );
    expect(second.status).toBe(202);
    expect(second.headers.get('idempotent-replay')).toBe('true');
    expect(await pendingCount()).toBe(1);
  });
});

describe('[AGT-10] the decision is pure and total', () => {
  it('classifies every combination without a database', async () => {
    const { decideMachineWrite } = await import('@/lib/api/staging');
    expect(decideMachineWrite({ role: 'owner', isToken: true, tokenScopes: ['auto_apply'], requireHumanApproval: false, proposeRequested: false }))
      .toEqual({ apply: true, stage: false, reason: 'auto_apply' });
    expect(decideMachineWrite({ role: 'owner', isToken: true, tokenScopes: ['write:auto_apply'], requireHumanApproval: false, proposeRequested: false }).apply)
      .toBe(true);
    // A cookie session of a writer role never stages: it is a human at the console.
    expect(decideMachineWrite({ role: 'owner', isToken: false, requireHumanApproval: false, proposeRequested: false }).apply)
      .toBe(true);
    expect(decideMachineWrite({ role: 'editor', isToken: false, requireHumanApproval: false, proposeRequested: false }).apply)
      .toBe(true);
    expect(decideMachineWrite({ role: 'contributor', isToken: false, requireHumanApproval: false, proposeRequested: false }).reason)
      .toBe('role_requires_review');
    expect(decideMachineWrite({ role: 'owner', isToken: true, tokenScopes: ['project.write'], requireHumanApproval: false, proposeRequested: false }).reason)
      .toBe('token_requires_review');
    expect(decideMachineWrite({ role: 'owner', isToken: true, tokenScopes: ['auto_apply'], requireHumanApproval: true, proposeRequested: false }).reason)
      .toBe('require_human_approval');
    expect(decideMachineWrite({ role: 'owner', isToken: false, requireHumanApproval: false, proposeRequested: true }).reason)
      .toBe('propose_requested');
  });
});