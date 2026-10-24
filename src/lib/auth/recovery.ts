import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Single-use recovery codes ([SEC-2], [SEC-10]).
 *
 * Eight codes are issued at enrolment, each 10 characters drawn from an
 * unambiguous alphabet (no I, O, 0, 1). Only the SHA-256 hash of each code is
 * stored; the plaintext set is returned once, to be shown to the owner and
 * never persisted. Comparison is constant time and a matched code is struck
 * from the stored list so it cannot be replayed.
 */

export const RECOVERY_CODE_COUNT = 8;
export const RECOVERY_CODE_LENGTH = 10;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ234567';

/** Hash a recovery code for storage ([SEC-10]: never store plaintext). */
export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(code.trim().toUpperCase(), 'utf8').digest('hex');
}

/** Generate one recovery code. */
export function generateRecoveryCode(bytes: number = RECOVERY_CODE_LENGTH): string {
  const raw = randomBytes(bytes);
  let out = '';
  for (let index = 0; index < RECOVERY_CODE_LENGTH; index += 1) out += ALPHABET[raw[index]! % ALPHABET.length];
  return out;
}

/** Generate the full set: plaintext for display once, hashes for storage. */
export function generateRecoveryCodes(count: number = RECOVERY_CODE_COUNT): {
  readonly plaintext: readonly string[];
  readonly hashes: readonly string[];
} {
  const plaintext: string[] = [];
  const seen = new Set<string>();
  while (plaintext.length < count) {
    const code = generateRecoveryCode();
    if (seen.has(code)) continue;
    seen.add(code);
    plaintext.push(code);
  }
  return { plaintext, hashes: plaintext.map(hashRecoveryCode) };
}

function constantTimeHashEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

export interface RecoveryRedemption {
  readonly matched: boolean;
  /** Remaining hashes, with the used entry removed. */
  readonly remaining: readonly string[];
}

/** Redeem a code against the stored hashes, burning it on success. */
export function redeemRecoveryCode(storedHashes: readonly string[], submitted: string): RecoveryRedemption {
  const candidate = hashRecoveryCode(submitted);
  const remaining: string[] = [];
  let matched = false;
  for (const stored of storedHashes) {
    if (!matched && constantTimeHashEqual(stored, candidate)) {
      matched = true;
      continue; // burn it: not carried into remaining
    }
    remaining.push(stored);
  }
  return { matched, remaining };
}

/** Parse the stored JSON array of recovery-code hashes, tolerating corruption. */
export function parseRecoveryHashes(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string' && /^[0-9a-f]{64}$/.test(entry));
  } catch {
    return [];
  }
}
