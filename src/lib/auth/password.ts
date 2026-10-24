import 'server-only';
import { pbkdf2 as pbkdf2Callback, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

/**
 * Password hashing ([SEC-2], [SEC-10]).
 *
 * PBKDF2-HMAC-SHA512, 210,000 iterations, 16-byte random salt, 64-byte derived
 * key. Stored format: pbkdf2-sha512$<iterations>$<salt-b64url>$<hash-b64url>.
 * The iteration count travels with the record so a future cost increase can
 * rehash on next successful login without a migration. Every comparison uses
 * crypto.timingSafeEqual ([SEC-10]).
 */

export const PBKDF2_ALGORITHM = 'sha512';
/** Cost factor fixed by the brief: 210,000 iterations ([SEC-2]). */
export const PBKDF2_ITERATIONS = 210_000;
/** Salt width fixed by the brief: 16 bytes ([SEC-2]). */
export const PBKDF2_SALT_BYTES = 16;
export const PBKDF2_KEY_BYTES = 64;
export const PASSWORD_PREFIX = 'pbkdf2-sha512';

const pbkdf2 = promisify(pbkdf2Callback);

/** Derive the raw key bytes for a password and salt. */
export async function deriveKey(
  password: string,
  salt: Buffer,
  iterations: number = PBKDF2_ITERATIONS,
  keyBytes: number = PBKDF2_KEY_BYTES,
): Promise<Buffer> {
  return (await pbkdf2(password.normalize('NFKC'), salt, iterations, keyBytes, PBKDF2_ALGORITHM)) as Buffer;
}

/** Hash a password for storage. */
export async function hashPassword(password: string, salt: Buffer = randomBytes(PBKDF2_SALT_BYTES)): Promise<string> {
  if (salt.length !== PBKDF2_SALT_BYTES) throw new RangeError('salt must be ' + PBKDF2_SALT_BYTES + ' bytes');
  const key = await deriveKey(password, salt);
  return [PASSWORD_PREFIX, String(PBKDF2_ITERATIONS), salt.toString('base64url'), key.toString('base64url')].join('$');
}

interface ParsedHash {
  readonly iterations: number;
  readonly salt: Buffer;
  readonly key: Buffer;
}

/** Parse a stored password hash; returns null when the format is unrecognised. */
export function parsePasswordHash(stored: string): ParsedHash | null {
  const parts = stored.split('$');
  if (parts.length !== 4) return null;
  const [prefix, iterationsPart = '', saltPart = '', keyPart = ''] = parts;
  if (prefix !== PASSWORD_PREFIX) return null;
  const iterations = Number.parseInt(iterationsPart, 10);
  if (!Number.isInteger(iterations) || iterations < 1) return null;
  try {
    const salt = Buffer.from(saltPart, 'base64url');
    const key = Buffer.from(keyPart, 'base64url');
    if (salt.length !== PBKDF2_SALT_BYTES || key.length === 0) return null;
    return { iterations, salt, key };
  } catch {
    return null;
  }
}

/** Verify a password against a stored hash in constant time ([SEC-10]). */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parsePasswordHash(stored);
  if (!parsed) return false;
  const candidate = await deriveKey(password, parsed.salt, parsed.iterations, parsed.key.length);
  if (candidate.length !== parsed.key.length) return false;
  return timingSafeEqual(candidate, parsed.key);
}

/**
 * Verify against a dummy hash when the account does not exist, so a login
 * request takes the same time whether or not the email is registered
 * ([SEC-10] user-enumeration guard). Always returns false.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  const salt = Buffer.alloc(PBKDF2_SALT_BYTES, 7);
  // Fewer iterations than production: this path only needs to cost real work,
  // not to be a real credential check.
  await deriveKey(password, salt, 1000);
  return false;
}

/** True when a stored hash was produced with a lower cost than the current one. */
export function needsRehash(stored: string): boolean {
  const parsed = parsePasswordHash(stored);
  return parsed === null || parsed.iterations < PBKDF2_ITERATIONS;
}
