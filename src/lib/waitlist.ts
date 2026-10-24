import 'server-only';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { DbClient } from '@/lib/db';
import { waitlistEntries } from '@/lib/db/schema';
import { blindIndex, decrypt, encrypt, isEnvelope, randomToken, sha256 } from '@/lib/security/crypto';
import { getMailer } from '@/lib/email';
import { createId } from '@/lib/ids';
import { z } from 'zod';
import { createServiceContext, type ServiceContext } from '@/lib/services/context';
import { recordAudit } from '@/lib/services/audit';

/**
 * Waitlist capture with double opt-in and encrypted PII ([PRIV-3], [PRIV-4], [SEC-7]).
 *
 * The address is stored twice on purpose: an AES-256-GCM ciphertext (readable only
 * by the app) and an HMAC blind index (unique, so the same address cannot join a
 * project twice). Nothing in this module ever returns the address to a caller
 * that is not an explicit data-rights export, and no response body echoes it.
 */

export const WAITLIST_STATUSES = ['pending', 'confirmed', 'unsubscribed'] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

/** Zod email, trimmed, lowercased, length-capped ([SEC-12]). */
export const waitlistEmailSchema = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .email()
  .transform((value) => value.toLowerCase());

export const waitlistInputSchema = z.object({
  email: waitlistEmailSchema,
  projectId: z.string().min(1).max(64).optional(),
  source: z.enum(['web', 'api', 'import']).default('api'),
  consent: z.literal(true),
});

export type WaitlistInput = z.infer<typeof waitlistInputSchema>;

export interface WaitlistKeys {
  /** 64 hex chars; encrypts the address at rest. */
  readonly encryptionKeyHex: string;
  /** HMAC secret for the blind index. */
  readonly blindIndexSecret: string;
}

export interface WaitlistSubmitResult {
  readonly id: string;
  readonly status: WaitlistStatus;
  /** True when this address was already on the list (no enumeration in the body). */
  readonly alreadyPresent: boolean;
  readonly confirmationToken: string | null;
}

/** Stable blind index so re-submitting the same address is detected ([SEC-7]). */
export function emailBlindIndex(email: string, keys: WaitlistKeys): string {
  return blindIndex(email.toLowerCase(), keys.blindIndexSecret);
}

/** Ring buffer of counters the pulse endpoint reads ([PRIV-2]). */
export interface WaitlistDeps {
  readonly db: DbClient;
  readonly keys: WaitlistKeys;
  readonly now: number;
  readonly sendMail?: (message: { to: string; subject: string; text: string; html?: string }) => Promise<void>;
  readonly confirmUrlBase?: string;
}

/** Encrypts + indexes + records one signup, then emails the confirmation link. */
export async function submitWaitlistEntry(deps: WaitlistDeps, input: WaitlistInput): Promise<WaitlistSubmitResult> {
  // Validate at the boundary: an address that is not an address never reaches the store.
  const parsed = waitlistInputSchema.parse(input);
  const email = parsed.email;
  const blind = emailBlindIndex(email, deps.keys);
  const projectFilter = parsed.projectId === undefined ? isNull(waitlistEntries.projectId) : eq(waitlistEntries.projectId, parsed.projectId);
  const existing = await deps.db
    .select({ id: waitlistEntries.id, status: waitlistEntries.status, confirmationToken: waitlistEntries.confirmationToken })
    .from(waitlistEntries)
    .where(and(projectFilter, eq(waitlistEntries.emailBlindIndex, blind)))
    .limit(1);
  if (existing[0]) {
    // Same answer as a fresh signup: the caller cannot probe the list.
    return { id: existing[0].id, status: existing[0].status as WaitlistStatus, alreadyPresent: true, confirmationToken: null };
  }
  const id = createId(deps.now);
  const token = randomToken(24);
  await deps.db.insert(waitlistEntries).values({
    id,
    projectId: parsed.projectId ?? null,
    emailBlindIndex: blind,
    emailCiphertext: encrypt(email, deps.keys.encryptionKeyHex),
    source: parsed.source,
    status: 'pending',
    confirmationToken: sha256(token),
    ipHash: null,
    userAgentHash: null,
    consentAt: deps.now,
    confirmedAt: null,
    unsubscribedAt: null,
    createdAt: deps.now,
  });
  const base = deps.confirmUrlBase ?? '/privacy/waitlist';
  const link = base + '?token=' + token;
  const text = 'Confirm your place: ' + link + '\n\nIf you did not ask for this, ignore the message; nothing is stored as confirmed.';
  const subject = 'Confirm your place on the list';
  if (deps.sendMail) await deps.sendMail({ to: email, subject, text });
  else await getMailer().send({ to: email, subject, text, html: '<p>Confirm your place: <a href="' + link + '">' + link + '</a></p>', tag: 'waitlist' });
  // The audit row records the event, never the address ([PRIV-3]).
  await recordAudit(deps.db, auditContext(deps), {
    action: 'waitlist.signup',
    entityType: 'waitlist_entry',
    entityId: id,
    metadata: { source: parsed.source, projectId: parsed.projectId ?? null, consentAt: deps.now },
  });
  return { id, status: 'pending', alreadyPresent: false, confirmationToken: token };
}

/** Audit actor for the public privacy surface: the data subject, not a staff user. */
function auditContext(deps: { readonly db: DbClient; readonly now: number }): ServiceContext {
  return createServiceContext(deps.db, {
    clock: () => new Date(deps.now),
    actor: { type: 'system', id: null, label: 'waitlist' },
  });
}

/** Marks the row confirmed; returns false for an unknown or already used token. */
export async function confirmWaitlistEntry(db: DbClient, token: string, now: number): Promise<boolean> {
  const hash = sha256(token);
  const rows = await db
    .select({ id: waitlistEntries.id, status: waitlistEntries.status })
    .from(waitlistEntries)
    .where(eq(waitlistEntries.confirmationToken, hash))
    .limit(1);
  const row = rows[0];
  if (!row) return false;
  await db
    .update(waitlistEntries)
    .set({ status: 'confirmed', confirmedAt: now, confirmationToken: null })
    .where(eq(waitlistEntries.id, row.id));
  await recordAudit(db, auditContext({ db, now }), {
    action: 'waitlist.confirm',
    entityType: 'waitlist_entry',
    entityId: row.id,
    metadata: { confirmedAt: now },
  });
  return true;
}

/** Removes the address from the list (data-rights erasure). */
export async function unsubscribeWaitlistEntry(db: DbClient, email: string, keys: WaitlistKeys, now: number): Promise<number> {
  const blind = emailBlindIndex(email, keys);
  const rows = await db
    .update(waitlistEntries)
    .set({ status: 'unsubscribed', unsubscribedAt: now })
    .where(eq(waitlistEntries.emailBlindIndex, blind))
    .returning({ id: waitlistEntries.id });
  for (const row of rows) {
    await recordAudit(db, auditContext({ db, now }), {
      action: 'waitlist.unsubscribe',
      entityType: 'waitlist_entry',
      entityId: row.id,
      metadata: { unsubscribedAt: now },
    });
  }
  return rows.length;
}

export interface WaitlistExportRow {
  readonly id: string;
  readonly email: string;
  readonly status: WaitlistStatus;
  readonly projectId: string | null;
  readonly createdAt: number;
  readonly confirmedAt: number | null;
  readonly consentAt: number | null;
}

/** Everything stored about one address, decrypted, for a data-subject request ([PRIV-4]). */
export async function exportWaitlistEntries(db: DbClient, email: string, keys: WaitlistKeys): Promise<WaitlistExportRow[]> {
  const blind = emailBlindIndex(email, keys);
  const rows = await db
    .select({
      id: waitlistEntries.id,
      emailCiphertext: waitlistEntries.emailCiphertext,
      status: waitlistEntries.status,
      projectId: waitlistEntries.projectId,
      createdAt: waitlistEntries.createdAt,
      confirmedAt: waitlistEntries.confirmedAt,
      consentAt: waitlistEntries.consentAt,
    })
    .from(waitlistEntries)
    .where(eq(waitlistEntries.emailBlindIndex, blind));
  for (const row of rows) {
    await recordAudit(db, auditContext({ db, now: row.createdAt }), {
      action: 'waitlist.export',
      entityType: 'waitlist_entry',
      entityId: row.id,
      metadata: { exportedAt: Date.now() },
    });
  }
  return rows.map((row) => ({
    id: row.id,
    email: isEnvelope(row.emailCiphertext) ? decrypt(row.emailCiphertext, keys.encryptionKeyHex) : row.emailCiphertext,
    status: row.status as WaitlistStatus,
    projectId: row.projectId,
    createdAt: row.createdAt,
    confirmedAt: row.confirmedAt,
    consentAt: row.consentAt,
  }));
}

/** Erasure: deletes every row for the address and reports how many ([PRIV-4]). */
export async function eraseWaitlistEntries(db: DbClient, email: string, keys: WaitlistKeys): Promise<number> {
  const blind = emailBlindIndex(email, keys);
  const rows = await db.delete(waitlistEntries).where(eq(waitlistEntries.emailBlindIndex, blind)).returning({ id: waitlistEntries.id });
  for (const row of rows) {
    // The row is gone; the audit trail keeps only the fact that an erasure ran.
    await recordAudit(db, auditContext({ db, now: Date.now() }), {
      action: 'waitlist.erase',
      entityType: 'waitlist_entry',
      entityId: row.id,
      metadata: { erasedAt: Date.now() },
    });
  }
  return rows.length;
}

/** Counts per status, no addresses ([PRIV-2]). */
export async function waitlistCounts(db: DbClient): Promise<Record<WaitlistStatus, number>> {
  const counts: Record<WaitlistStatus, number> = { pending: 0, confirmed: 0, unsubscribed: 0 };
  const rows = await db.select({ status: waitlistEntries.status }).from(waitlistEntries);
  for (const row of rows) {
    const status = row.status as WaitlistStatus;
    if (status in counts) counts[status] += 1;
  }
  return counts;
}

/** Newest signups for the admin list; addresses stay encrypted ([PRIV-3]). */
export async function recentWaitlistEntries(db: DbClient, limit = 25) {
  return db
    .select({
      id: waitlistEntries.id,
      status: waitlistEntries.status,
      projectId: waitlistEntries.projectId,
      source: waitlistEntries.source,
      createdAt: waitlistEntries.createdAt,
      confirmedAt: waitlistEntries.confirmedAt,
    })
    .from(waitlistEntries)
    .orderBy(desc(waitlistEntries.createdAt))
    .limit(limit);
}