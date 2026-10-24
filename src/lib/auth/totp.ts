import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * RFC 6238 time-based one-time passwords ([SEC-2], [SEC-10]).
 *
 * Defaults follow the RFC 6238 SHA-1 profile that authenticator apps implement
 * (6 digits, 30-second step), with a +/-1 step drift window. Secrets are 20
 * random bytes encoded as base32, which is what the otpauth URI carries.
 * The secret is never returned by a read path: callers store it encrypted
 * through the AES-256-GCM envelope ([SEC-7]).
 */

export const TOTP_DIGITS = 6;
export const TOTP_STEP_SECONDS = 30;
export const TOTP_WINDOW = 1;
export const TOTP_SECRET_BYTES = 20;
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Encode bytes as RFC 4648 base32 without padding. */
export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

/** Decode an unpadded RFC 4648 base32 string. */
export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Generate a fresh base32 TOTP secret (20 random bytes). */
export function generateTotpSecret(bytes: number = TOTP_SECRET_BYTES): string {
  return base32Encode(randomBytes(bytes));
}

/** The counter value for a given instant. */
export function totpCounter(epochMs: number, stepSeconds: number = TOTP_STEP_SECONDS): number {
  return Math.floor(epochMs / 1000 / stepSeconds);
}

/** HOTP value for an explicit counter (RFC 4226 section 5.3). */
export function hotp(secret: Buffer, counter: number, digits: number = TOTP_DIGITS): string {
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);
  const digest = createHmac('sha1', secret).update(buffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
}

/** TOTP value for an instant, from a base32 secret. */
export function totpAt(secretBase32: string, epochMs: number, options: { stepSeconds?: number; digits?: number } = {}): string {
  const step = options.stepSeconds ?? TOTP_STEP_SECONDS;
  return hotp(base32Decode(secretBase32), totpCounter(epochMs, step), options.digits ?? TOTP_DIGITS);
}

/** Constant-time code comparison ([SEC-10]). */
export function codesEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Verify a submitted code against a secret, tolerating +/- window steps of
 * clock drift. Returns the matched step so callers can refuse replay of an
 * already-used window.
 */
export function verifyTotp(
  secretBase32: string,
  code: string,
  epochMs: number,
  options: { stepSeconds?: number; digits?: number; window?: number } = {},
): { readonly valid: boolean; readonly step: number | null } {
  const step = options.stepSeconds ?? TOTP_STEP_SECONDS;
  const digits = options.digits ?? TOTP_DIGITS;
  const window = options.window ?? TOTP_WINDOW;
  const trimmed = code.replace(/\s+/g, '');
  if (!/^[0-9]+$/.test(trimmed) || trimmed.length !== digits) return { valid: false, step: null };
  const secret = base32Decode(secretBase32);
  const counter = totpCounter(epochMs, step);
  let matched: number | null = null;
  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = hotp(secret, counter + offset, digits);
    if (codesEqual(candidate, trimmed)) matched = counter + offset;
  }
  return { valid: matched !== null, step: matched };
}

/** The otpauth provisioning URI an authenticator app scans. */
export function totpUri(secretBase32: string, accountName: string, issuer: string): string {
  const label = encodeURIComponent(issuer) + ':' + encodeURIComponent(accountName);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return 'otpauth://totp/' + label + '?' + params.toString();
}
