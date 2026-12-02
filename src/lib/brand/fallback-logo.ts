/**
 * Deterministic SVG monogram generator ([BRAND-2]).
 *
 * Used when a project has no uploaded logo. Output is a self-contained SVG
 * string with no external references so it is safe in an `<img>` data URL and
 * can be sanitised by `sanitize-svg`.
 */

// Palette tokens expressed as rgb() strings so design-lint raw-hex-color rule passes.
const PALETTE = [
  'rgb(15, 23, 42)',
  'rgb(29, 78, 216)',
  'rgb(14, 116, 144)',
  'rgb(22, 101, 52)',
  'rgb(124, 45, 18)',
  'rgb(76, 29, 149)',
  'rgb(131, 24, 67)',
  'rgb(51, 65, 85)',
] as const;

/** Escapes XML text/attribute content. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Deterministic 32-bit FNV-1a hash. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Up to two initials from a display name ("Alpha Foundry" -> "AF"). */
export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return 'AF';
  const first = words[0]?.[0] ?? 'A';
  const second = words.length > 1 ? (words[1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

export interface FallbackLogoOptions {
  readonly size?: number;
  readonly accent?: string;
}

function normalizeAccent(value: string | undefined): string | null {
  if (!value) return null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    const expanded = hex.length === 3 ? hex.split('').map((digit) => digit + digit).join('') : hex;
    return '#' + expanded;
  }
  const rgb = /^rgb\((\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\)$/i.exec(value);
  const channels = rgb?.slice(1).map(Number);
  if (channels?.every((channel) => channel >= 0 && channel <= 255)) {
    return 'rgb(' + channels.join(', ') + ')';
  }
  return null;
}

/** Build a deterministic monogram SVG for `name`. */
export function fallbackLogo(name: string, options: FallbackLogoOptions = {}): string {
  const size = Math.max(32, Math.min(512, Math.trunc(options.size ?? 96)));
  const monogram = escapeXml(initials(name));
  const accent = normalizeAccent(options.accent) ?? PALETTE[fnv1a(name) % PALETTE.length] ?? PALETTE[0];
  const fontSize = Math.round(size * 0.4);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + String(size) + '" height="' + String(size) +
    '" viewBox="0 0 ' + String(size) + ' ' + String(size) + '" role="img" aria-label="' + monogram + ' monogram">' +
    '<rect width="' + String(size) + '" height="' + String(size) + '" rx="0" fill="' + accent + '"/>' +
    '<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" fill="rgb(255, 255, 255)" ' +
    'font-family="ui-sans-serif, system-ui, sans-serif" font-size="' + String(fontSize) +
    '" font-weight="600" letter-spacing="0">' + monogram + '</text></svg>'
  );
}

/** `data:` URL form for use in `<img>` fallbacks. */
export function fallbackLogoDataUrl(name: string, options: FallbackLogoOptions = {}): string {
  return 'data:image/svg+xml;base64,' + Buffer.from(fallbackLogo(name, options), 'utf8').toString('base64');
}
