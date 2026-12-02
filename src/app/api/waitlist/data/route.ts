import 'server-only';
import { apiOk, problem, readJsonBody } from '@/lib/api';
import { route } from '@/lib/api/route';
import { getPublicBaseUrl } from '@/lib/content/studio';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { getMailer } from '@/lib/email';
import { resolveKv } from '@/lib/kv';
import { randomToken, sha256 } from '@/lib/security/crypto';
import { fixedWindowIncrement } from '@/lib/security/rate-limit';
import { z } from 'zod';
import { eraseWaitlistEntries, exportWaitlistEntries, unsubscribeWaitlistEntry, type WaitlistKeys } from '@/lib/waitlist';

/**
 * Data-subject requests over the waitlist ([PRIV-4]).
 *
 * POST asks for an export or an erasure: the response is a generic 202 and the
 * link is emailed to the address on the list, so a caller cannot read or delete
 * somebody else's record by guessing an address. GET with an export token
 * returns the export and redirects an erasure token to a confirmation page;
 * only an explicit DELETE from that page performs the erasure.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  action: z.enum(['export', 'erase']).default('export'),
});

const TOKEN_TTL_SECONDS = 1800;

function keys(): WaitlistKeys {
  const masterKeyHex = getConfig().security.masterKeyHex;
  return { encryptionKeyHex: masterKeyHex, blindIndexSecret: sha256('waitlist-blind-index:' + masterKeyHex) };
}

function tokenKey(token: string): string {
  return 'waitlist:data:' + sha256(token);
}

export const POST = route(
  async ({ request, requestId }) => {
    const kv = await resolveKv();
    const forwarded = request.headers.get('x-forwarded-for') ?? 'local';
    const limit = await fixedWindowIncrement(kv, 'waitlist-data:' + sha256(forwarded).slice(0, 16), 5, 60);
    if (!limit.allowed) return problem(429, 'rate_limited', 'Too many data requests from this address', { requestId });
    const body = await readJsonBody(request, requestSchema, { requestId });
    const token = randomToken(24);
    await kv.set(tokenKey(token), { email: body.email, action: body.action }, TOKEN_TTL_SECONDS);
    const baseUrl = (await getPublicBaseUrl()).replace(/\/$/, '');
    const link = body.action === 'erase'
      ? baseUrl + '/privacy/my-data?confirm=erase&token=' + encodeURIComponent(token)
      : baseUrl + '/api/waitlist/data?token=' + encodeURIComponent(token);
    await getMailer().send({
      to: body.email,
      subject: body.action === 'erase' ? 'Confirm deleting your waitlist data' : 'Your waitlist data export',
      text: body.action === 'erase'
        ? 'Open this link within 30 minutes to confirm deleting your waitlist data: ' + link
        : 'Open this link within 30 minutes to download your waitlist data: ' + link,
      html: '<p><a href="' + link + '">' + link + '</a></p>',
      tag: 'privacy',
    });
    // Deliberately identical for both actions and for an unknown address.
    return apiOk({ status: 'sent' as const }, { status: 202, requestId });
  },
  { methods: ['POST'] },
);

async function resolveToken(request: Request): Promise<{ token: string; email: string; action: 'export' | 'erase' } | null> {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  if (token.length < 16) return null;
  const kv = await resolveKv();
  const stored = await kv.get<{ email: string; action: 'export' | 'erase' }>(tokenKey(token));
  if (!stored) return null;
  return { token, email: stored.email, action: stored.action };
}

export const GET = route(
  async ({ request, requestId }) => {
    const resolved = await resolveToken(request);
    if (!resolved) return problem(404, 'invalid_token', 'This link is invalid or has expired', { requestId });
    if (resolved.action === 'erase') {
      const confirmationUrl = (await getPublicBaseUrl()).replace(/\/$/, '') + '/privacy/my-data?confirm=erase&token=' + encodeURIComponent(resolved.token);
      return new Response(null, { status: 303, headers: { Location: confirmationUrl } });
    }
    const rows = await exportWaitlistEntries(getDb().db, resolved.email, keys());
    return apiOk({ entries: rows }, { requestId });
  },
  { methods: ['GET'] },
);

export const DELETE = route(
  async ({ request, requestId }) => {
    const resolved = await resolveToken(request);
    if (!resolved) return problem(404, 'invalid_token', 'This link is invalid or has expired', { requestId });
    if (resolved.action !== 'erase') return problem(409, 'wrong_action', 'This link only permits a data export', { requestId });
    const erased = await eraseWaitlistEntries(getDb().db, resolved.email, keys());
    const unsubscribed = await unsubscribeWaitlistEntry(getDb().db, resolved.email, keys(), Date.now());
    const kv = await resolveKv();
    await kv.del(tokenKey(resolved.token));
    return apiOk({ erased, unsubscribed }, { requestId });
  },
  { methods: ['DELETE'] },
);
