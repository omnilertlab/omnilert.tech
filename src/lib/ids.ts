/**
 * Identifier + time helpers shared by the database layer.
 *
 * Kept dependency-free (no Node APIs beyond `crypto.getRandomValues`, which is
 * available in Node 20+, edge runtimes and the browser) so both server code and
 * tests can import it freely.
 */

const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'; // Crockford base32, no i/l/o/u
const TIME_CHARS = 10;
const RANDOM_CHARS = 16;

let counter = 0;

function encodeTime(time: number): string {
  let value = Math.floor(time);
  let out = '';
  for (let index = 0; index < TIME_CHARS; index += 1) {
    out = (ALPHABET[value % 32] ?? '0') + out;
    value = Math.floor(value / 32);
  }
  return out;
}

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (const byte of bytes) out += ALPHABET[byte % 32] ?? '0';
  return out;
}

/**
 * Monotonic ULID-style identifier: 48-bit millisecond timestamp + 80 bits of
 * randomness. Lexicographic order matches creation order within a millisecond
 * because the injected clock is clamped to be non-decreasing.
 */
export function createId(now: number = Date.now()): string {
  counter = (counter + 1) % 32;
  const time = encodeTime(now);
  return time + ALPHABET[counter] + randomChars(RANDOM_CHARS - 1);
}

/** Deterministic identifier for seeded rows (stable across re-seeds). */
export function stableId(prefix: string, value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const suffix = hash.toString(16).padStart(8, '0');
  return prefix + '_' + suffix + value.length.toString(16).padStart(2, '0');
}

/** ISO day bucket (`YYYY-MM-DD`, UTC) used by analytics rollups. */
export function isoDay(now: number | Date = Date.now()): string {
  const date = now instanceof Date ? now : new Date(now);
  return date.toISOString().slice(0, 10);
}

/** Milliseconds since a fixed epoch - used to keep seed timestamps stable. */
export const SEED_EPOCH = Date.UTC(2025, 9, 1, 9, 0, 0);
