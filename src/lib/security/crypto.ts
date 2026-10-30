import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * AES-256-GCM envelope encryption + hashing primitives ([SEC-7], [SEC-10]).
 *
 * Envelope format: `v1:<iv-b64url>:<tag-b64url>:<ciphertext-b64url>`.
 * All comparison helpers use `crypto.timingSafeEqual` ([SEC-10]).
 */

export const ENVELOPE_PREFIX = 'v1';
const IV_BYTES = 12;

function keyFromHex(hex: string): Buffer {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('MASTER_ENCRYPTION_KEY must be 64 hexadecimal characters');
  return Buffer.from(hex, 'hex');
}

/** Encrypt UTF-8 `plaintext` with a 64-hex-char key. */
export function encrypt(plaintext: string, keyHex: string, iv?: Buffer): string {
  const key = keyFromHex(keyHex);
  const ivBytes = iv ?? randomBytes(IV_BYTES);
  if (ivBytes.length !== IV_BYTES) throw new Error('IV must be 12 bytes');
  const cipher = createCipheriv('aes-256-gcm', key, ivBytes);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [ENVELOPE_PREFIX, ivBytes.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join(':');
}

/** Decrypt an envelope produced by {@link encrypt}; throws on tampering. */
export function decrypt(envelope: string, keyHex: string): string {
  const parts = envelope.split(':');
  if (parts.length !== 4 || parts[0] !== ENVELOPE_PREFIX) throw new Error('Malformed ciphertext envelope');
  const [, ivPart = '', tagPart = '', dataPart = ''] = parts;
  const key = keyFromHex(keyHex);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivPart, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, 'base64url')), decipher.final()]).toString('utf8');
}

/** True when `value` looks like an envelope produced by {@link encrypt}. */
export function isEnvelope(value: string): boolean {
  // Columns that hold envelopes are nullable or carry plaintext in zero-env
  // mode, so callers probe arbitrary row values; a non-string is simply not an
  // envelope (found by the A11 RUNBOOK walkthrough on keys:rotate).
  if (typeof value !== 'string') return false;
  const parts = value.split(':');
  return parts.length === 4 && parts[0] === ENVELOPE_PREFIX;
}

/** Re-encrypt an envelope under a new key (key rotation, [SEC-7]). */
export function rotateEnvelope(envelope: string, oldKeyHex: string, newKeyHex: string): string {
  return encrypt(decrypt(envelope, oldKeyHex), newKeyHex);
}

/** Constant-time string comparison ([SEC-10]). */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a, 'utf8').digest();
  const right = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(left, right);
}

/** URL-safe random token (default 32 bytes). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** SHA-256 hex digest. */
export function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

/** HMAC-SHA256 hex digest. */
export function hmacSha256(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('hex');
}

/** Blind index for PII lookups ([PRIV-3]). */
export function blindIndex(value: string, secret: string): string {
  return hmacSha256(value.trim().toLowerCase(), secret);
}

/** Deterministic keyed hash used to rotate daily salts ([PRIV-2]). */
export function dailySalt(date: Date, secret: string): string {
  return hmacSha256(date.toISOString().slice(0, 10), secret).slice(0, 32);
}
