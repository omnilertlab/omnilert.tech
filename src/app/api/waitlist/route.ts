import 'server-only';
import { apiOk, problem, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getPublicBaseUrl } from '@/lib/content/studio';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { sha256 } from '@/lib/security/crypto';
import { resolveKv } from '@/lib/kv';
import { fixedWindowIncrement } from '@/lib/security/rate-limit';
import {
  confirmWaitlistEntry,
  submitWaitlistEntry,
  waitlistInputSchema,
  type WaitlistKeys,
} from '@/lib/waitlist';

/**
 * POST /api/waitlist - double opt-in signup ([PRIV-3]).
 *
 * The body is zod-validated, the address is encrypted at rest and never echoed
 * back, and the answer is identical for a new address and one already on the list
 * so the endpoint cannot be used to test whether somebody signed up.
 *
 * GET /api/waitlist?token=... confirms the double opt-in link.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function keys(): WaitlistKeys {
  const config = getConfig();
  const masterKeyHex = config.security.masterKeyHex;
  return {
    encryptionKeyHex: masterKeyHex,
    // Domain-separated from the encryption key so the blind index and the
    // ciphertext never share key material ([SEC-7]).
    blindIndexSecret: sha256('waitlist-blind-index:' + masterKeyHex),
  };
}

export const POST = route(
  async ({ request, requestId }) => {
    const kv = await resolveKv();
    const forwarded = request.headers.get('x-forwarded-for') ?? 'local';
    const limit = await fixedWindowIncrement(kv, 'waitlist:' + sha256(forwarded).slice(0, 16), 10, 60);
    if (!limit.allowed) return problem(429, 'rate_limited', 'Too many signups from this address', { requestId });
    const body = await readJsonBody(request, waitlistInputSchema, { requestId });
    const result = await submitWaitlistEntry(
      { db: getDb().db, keys: keys(), now: Date.now(), confirmUrlBase: (await getPublicBaseUrl()).replace(/\/$/, '') + '/privacy/waitlist' },
      {
        email: body.email,
        consent: true,
        source: body.source ?? 'api',
        ...(body.projectId === undefined ? {} : { projectId: body.projectId }),
      },
    );
    // Same status and body whether or not the address was already present.
    return apiOk({ status: 'pending' as const, id: result.id }, { status: 202, requestId });
  },
  { methods: ['POST'] },
);

export const GET = route(
  async ({ request, requestId }) => {
    const token = new URL(request.url).searchParams.get('token') ?? '';
    if (token.length < 16) return problem(422, 'validation_failed', 'A confirmation token is required', { requestId });
    const confirmed = await confirmWaitlistEntry(getDb().db, token, Date.now());
    return apiOk({ confirmed }, { requestId });
  },
  { methods: ['GET'] },
);