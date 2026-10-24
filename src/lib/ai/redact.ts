import 'server-only';

/**
 * Persistence redaction ([PRIV-3], [SEC-7]).
 *
 * Runs are recorded for cost and audit purposes, but a prompt or completion can
 * quote the operator's source data. Anything that looks like a credential, a
 * session token, an API key or a personal email is replaced before the snapshot
 * is written to `ai_runs`, so the log can never become a secret store.
 */

/** One redaction rule: what it matches and the marker that replaces it. */
export const REDACTION_RULES: readonly { readonly rule: string; readonly pattern: RegExp; readonly replacement: string }[] = [
  { rule: 'api_key', pattern: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}/g, replacement: '[redacted:api-key]' },
  { rule: 'foundry_token', pattern: /\bfnd_[A-Za-z0-9_-]{16,}/g, replacement: '[redacted:token]' },
  { rule: 'bearer', pattern: /\bbearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi, replacement: '[redacted:bearer]' },
  { rule: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, replacement: '[redacted:jwt]' },
  { rule: 'email', pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replacement: '[redacted:email]' },
  { rule: 'totp_secret', pattern: /\b[A-Z2-7]{32}\b/g, replacement: '[redacted:secret]' },
  { rule: 'private_key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, replacement: '[redacted:private-key]' },
];

/** Redacts one string ([PRIV-3]). */
export function redactString(value: string): string {
  let output = value;
  for (const { pattern, replacement } of REDACTION_RULES) {
    pattern.lastIndex = 0;
    output = output.replace(pattern, replacement);
  }
  return output;
}

/**
 * Redacts every string inside a structured value ([PRIV-3]).
 *
 * Cyclic or unserialisable values are replaced by their type name rather than
 * throwing, because redaction must never be the reason a run is lost.
 */
export function redactSensitive(value: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (typeof value === 'string') return redactString(value);
  if (value === null || typeof value !== 'object') return value;
  const asObject = value as object;
  if (seen.has(asObject)) return '[circular]';
  seen.add(asObject);
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item, seen));
  const output: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const redactedKey = redactString(key);
    output[redactedKey] = redactSensitive(entry, seen);
  }
  return output;
}

/** JSON for persistence: redacted, and never larger than `maxChars`. */
export function redactedJson(value: unknown, maxChars = 8000): string {
  let text: string;
  try {
    text = JSON.stringify(redactSensitive(value)) ?? '{}';
  } catch {
    return JSON.stringify({ unserialisable: true });
  }
  return text.length > maxChars ? JSON.stringify({ truncated: true, preview: text.slice(0, maxChars) }) : text;
}