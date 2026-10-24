import 'server-only';
import { and, eq, isNull } from 'drizzle-orm';
import type { DbExecutor } from '@/lib/db';
import { users } from '@/lib/db/schema';
import type { UserRow } from '@/lib/db/schema';
import { blindIndex, decrypt, encrypt } from '@/lib/security/crypto';
import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from '@/lib/auth/password';
import { generateTotpSecret, totpUri, verifyTotp } from '@/lib/auth/totp';
import { generateRecoveryCodes, parseRecoveryHashes, redeemRecoveryCode } from '@/lib/auth/recovery';
import type { UserRole } from '@/lib/db/schema';
import { systemClock, type Clock } from '@/lib/types';

/**
 * Credential service: password login, TOTP enrolment and verification, recovery
 * codes ([SEC-2], [SEC-7], [SEC-10]).
 *
 * Secrets never travel in plaintext:
 *  - passwords are PBKDF2 hashes (`password.ts`);
 *  - the TOTP secret is stored inside an AES-256-GCM envelope keyed by
 *    `MASTER_ENCRYPTION_KEY` ([SEC-7]) - the plaintext exists only for the single
 *    response that also returns the otpauth URI;
 *  - recovery codes are stored as SHA-256 hashes only.
 */

export interface AuthSecrets {
  readonly sessionSecret: string;
  readonly masterKeyHex: string;
}

export type LoginOutcome =
  | { readonly status: 'ok'; readonly user: UserRow }
  | { readonly status: 'invalid' }
  | { readonly status: 'totp_required'; readonly user: UserRow }
  | { readonly status: 'disabled' };

/** Look up a user by email using the normalised (lowercase) form. */
export async function findUserByEmail(db: DbExecutor, email: string): Promise<UserRow | null> {
  const normalised = email.trim().toLowerCase();
  if (!normalised) return null;
  const rows = await db.select().from(users).where(eq(users.email, normalised)).limit(1);
  return rows[0] ?? null;
}

/** Blind index for magic-link lookup by email ([PRIV-3]). */
export function emailBlindIndex(email: string, secret: string): string {
  return blindIndex(email.trim().toLowerCase(), secret);
}

/**
 * Verify a password login.
 *
 * When the account does not exist the same PBKDF2 work is performed against a
 * dummy hash so timing does not reveal registration ([SEC-10]). A user with TOTP
 * enabled returns `totp_required`: authentication is not complete until the
 * second factor is verified ([SEC-2]).
 */
export async function verifyLogin(
  db: DbExecutor,
  email: string,
  password: string,
): Promise<LoginOutcome> {
  const user = await findUserByEmail(db, email);
  if (!user || !user.passwordHash) {
    await verifyAgainstDummy(password);
    return { status: 'invalid' };
  }
  if (user.disabledAt !== null) {
    await verifyAgainstDummy(password);
    return { status: 'disabled' };
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return { status: 'invalid' };
  if (user.totpEnabled) return { status: 'totp_required', user };
  return { status: 'ok', user };
}

/** Set (or replace) a user's password. Rehash-on-login upgrades live in {@link maybeRehash}. */
export async function setPassword(db: DbExecutor, userId: string, password: string, now: Clock = systemClock): Promise<string> {
  const hash = await hashPassword(password);
  await db.update(users).set({ passwordHash: hash, updatedAt: now().getTime() }).where(eq(users.id, userId));
  return hash;
}

/** True when the stored hash predates the current cost factor. */
export function passwordNeedsRehash(stored: string | null): boolean {
  return stored !== null && needsRehash(stored);
}

/** Upgrade a stored hash to the current cost factor after a successful login. */
export async function maybeRehash(db: DbExecutor, user: UserRow, password: string, now: Clock = systemClock): Promise<boolean> {
  if (!passwordNeedsRehash(user.passwordHash)) return false;
  await setPassword(db, user.id, password, now);
  return true;
}

export interface TotpEnrolment {
  readonly secret: string;
  readonly otpauthUri: string;
  readonly recoveryCodes: readonly string[];
}

/**
 * Begin TOTP enrolment: generate a secret, wrap it in an envelope, and issue the
 * recovery-code set. TOTP stays disabled until a code is confirmed, so a failed
 * enrolment cannot lock the owner out.
 */
export async function beginTotpEnrolment(
  db: DbExecutor,
  user: { id: string; email: string },
  secrets: AuthSecrets,
  issuer: string,
  now: Clock = systemClock,
): Promise<TotpEnrolment> {
  const secret = generateTotpSecret();
  const recovery = generateRecoveryCodes();
  await db
    .update(users)
    .set({
      totpSecretCiphertext: encrypt(secret, secrets.masterKeyHex),
      totpEnabled: false,
      recoveryCodesJson: JSON.stringify(recovery.hashes),
      updatedAt: now().getTime(),
    })
    .where(eq(users.id, user.id));
  return { secret, otpauthUri: totpUri(secret, user.email, issuer), recoveryCodes: recovery.plaintext };
}

/** Confirm enrolment with the first code from the authenticator app. */
export async function confirmTotpEnrolment(
  db: DbExecutor,
  user: UserRow,
  secrets: AuthSecrets,
  code: string,
  now: Clock = systemClock,
): Promise<boolean> {
  if (!user.totpSecretCiphertext) return false;
  const secret = decrypt(user.totpSecretCiphertext, secrets.masterKeyHex);
  const result = verifyTotp(secret, code, now().getTime());
  if (!result.valid) return false;
  await db.update(users).set({ totpEnabled: true, updatedAt: now().getTime() }).where(eq(users.id, user.id));
  return true;
}

/** Decrypt a user's TOTP secret; throws when absent or tampered with. */
export function readTotpSecret(user: UserRow, secrets: AuthSecrets): string | null {
  if (!user.totpSecretCiphertext) return null;
  return decrypt(user.totpSecretCiphertext, secrets.masterKeyHex);
}

export type TotpOutcome = 'ok' | 'invalid' | 'not_enrolled';

/** Verify a second factor, accepting a TOTP code or burning a recovery code. */
export async function verifySecondFactor(
  db: DbExecutor,
  user: UserRow,
  secrets: AuthSecrets,
  submitted: string,
  now: Clock = systemClock,
): Promise<TotpOutcome> {
  const secret = readTotpSecret(user, secrets);
  if (!secret || !user.totpEnabled) return 'not_enrolled';
  const normalised = submitted.trim().toUpperCase();
  const totp = verifyTotp(secret, normalised, now().getTime());
  if (totp.valid) return 'ok';
  const hashes = parseRecoveryHashes(user.recoveryCodesJson ?? '[]');
  const redemption = redeemRecoveryCode(hashes, normalised);
  if (!redemption.matched) return 'invalid';
  await db
    .update(users)
    .set({ recoveryCodesJson: JSON.stringify(redemption.remaining), updatedAt: now().getTime() })
    .where(eq(users.id, user.id));
  return 'ok';
}

/** Create a user with a role ([ADM-18]). Used by admin tooling and tests. */
export async function createUser(
  db: DbExecutor,
  input: { readonly email: string; readonly displayName?: string; readonly role?: UserRole; readonly password?: string },
  now: Clock = systemClock,
): Promise<UserRow> {
  const nowMs = now().getTime();
  const id = 'usr_' + nowMs.toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  await db.insert(users).values({
    id,
    email: input.email.trim().toLowerCase(),
    displayName: input.displayName ?? '',
    role: input.role ?? 'viewer',
    passwordHash,
    totpEnabled: false,
    recoveryCodesJson: '[]',
    createdAt: nowMs,
    updatedAt: nowMs,
  });
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  const created = rows[0];
  if (!created) throw new Error('user insert failed');
  return created;
}

/** Mark the last successful login. */
export async function stampLogin(db: DbExecutor, userId: string, now: Clock = systemClock): Promise<void> {
  await db.update(users).set({ lastLoginAt: now().getTime() }).where(eq(users.id, userId));
}

/** Count live (non-revoked-disabled) users holding a role, for role-matrix tests. */
export async function countUsersWithRole(db: DbExecutor, role: UserRole): Promise<number> {
  const rows = await db.select({ id: users.id }).from(users).where(and(eq(users.role, role), isNull(users.disabledAt)));
  return rows.length;
}
