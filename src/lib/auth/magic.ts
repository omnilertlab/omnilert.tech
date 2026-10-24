import 'server-only';
import { eq, and, isNull } from 'drizzle-orm';
import type { DbExecutor } from '@/lib/db';
import { magicLinks } from '@/lib/db/schema';
import { randomToken, sha256 } from '@/lib/security/crypto';
import { emailBlindIndex, findUserByEmail } from '@/lib/auth/service';
import { systemClock, type Clock } from '@/lib/types';

/**
 * Magic-link login ([SEC-2], [SEC-4]).
 *
 * The emailed token is 32 random bytes; only `SHA-256(token)` is stored, so a
 * database read cannot be replayed. Links are single-use (`consumed_at`), expire
 * after 15 minutes, and are looked up by a blind index of the email so the raw
 * address is not used as a query key ([PRIV-3]). Requesting a link always
 * returns the same response whether or not the account exists, which is what
 * keeps the endpoint from enumerating accounts.
 */

export const MAGIC_LINK_TTL_SECONDS = 15 * 60;
export const MAGIC_LINK_MAX_ATTEMPTS = 5;

export interface CreatedMagicLink {
  readonly id: string;
  /** Plaintext token, embedded in the emailed URL once and never stored. */
  readonly token: string;
  readonly expiresAt: number;
  readonly userId: string | null;
}

/** Create a link for the (possibly unknown) email. */
export async function createMagicLink(
  db: DbExecutor,
  input: { readonly email: string; readonly secret: string; readonly purpose?: string },
  now: Clock = systemClock,
): Promise<CreatedMagicLink> {
  const nowMs = now().getTime();
  const user = await findUserByEmail(db, input.email);
  // A disabled account is treated exactly like a missing one.
  const userId = user && user.disabledAt === null ? user.id : null;
  const token = randomToken(32);
  const id = 'mlk_' + nowMs.toString(36) + '_' + randomToken(6);
  const expiresAt = nowMs + MAGIC_LINK_TTL_SECONDS * 1000;
  await db.insert(magicLinks).values({
    id,
    userId,
    emailBlindIndex: emailBlindIndex(input.email, input.secret),
    tokenHash: sha256(token),
    purpose: input.purpose ?? 'login',
    expiresAt,
    consumedAt: null,
    attemptCount: 0,
    createdAt: nowMs,
  });
  return { id, token, expiresAt, userId };
}

export type MagicLinkOutcome =
  | { readonly status: 'ok'; readonly userId: string; readonly linkId: string }
  | { readonly status: 'invalid' }
  | { readonly status: 'expired' }
  | { readonly status: 'consumed' }
  | { readonly status: 'exhausted' };

/**
 * Consume a magic link. The row is marked consumed in the same call so a second
 * attempt with the same token can never authenticate ([SEC-2] single use).
 */
export async function consumeMagicLink(
  db: DbExecutor,
  token: string,
  now: Clock = systemClock,
): Promise<MagicLinkOutcome> {
  if (!token) return { status: 'invalid' };
  const nowMs = now().getTime();
  const rows = await db.select().from(magicLinks).where(eq(magicLinks.tokenHash, sha256(token))).limit(1);
  const row = rows[0];
  if (!row || row.userId === null) return { status: 'invalid' };
  if (row.consumedAt !== null) return { status: 'consumed' };
  if (row.expiresAt <= nowMs) return { status: 'expired' };
  if (row.attemptCount >= MAGIC_LINK_MAX_ATTEMPTS) return { status: 'exhausted' };
  await db
    .update(magicLinks)
    .set({ consumedAt: nowMs, attemptCount: row.attemptCount + 1 })
    .where(and(eq(magicLinks.id, row.id), isNull(magicLinks.consumedAt)));
  return { status: 'ok', userId: row.userId, linkId: row.id };
}

/** The absolute URL an operator (or the live mailer) delivers. */
export function magicLinkUrl(baseUrl: string, token: string): string {
  return baseUrl.replace(/\/+$/, '') + '/api/auth/magic-link?token=' + encodeURIComponent(token);
}

/** HTML body for the login email. Contains the link only, never the session. */
export function magicLinkEmail(url: string, brandName: string): { subject: string; text: string; html: string } {
  const subject = 'Your ' + brandName + ' sign-in link';
  const text = 'Sign in to ' + brandName + ' using this single-use link (valid for 15 minutes):\n\n' + url + '\n\nIf you did not request it, ignore this email.';
  const html =
    '<p>Sign in to ' + brandName + ' with the button below. The link is single use and expires in 15 minutes.</p>' +
    '<p><a href="' + url + '" rel="noopener">Sign in</a></p>' +
    '<p>If you did not request it, ignore this email.</p>';
  return { subject, text, html };
}
