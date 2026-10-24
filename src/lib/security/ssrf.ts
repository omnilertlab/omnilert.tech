/**
 * SSRF guard ([SEC-8]).
 *
 * `assertSafeExternalUrl` blocks non-http(s) schemes, loopback, private,
 * link-local, carrier-grade NAT, multicast and cloud metadata addresses for
 * both IPv4 and IPv6 (including IPv4-mapped and IPv4-compatible forms).
 */

export class SsrfBlockedError extends Error {
  readonly url: string;
  readonly reason: string;

  constructor(url: string, reason: string) {
    super('Blocked unsafe URL (' + reason + '): ' + url);
    this.name = 'SsrfBlockedError';
    this.url = url;
    this.reason = reason;
  }
}

const BLOCKED_HOSTS = new Set(['localhost', 'localhost.localdomain', 'metadata', 'metadata.google.internal', 'instance-data']);

export function parseIpv4(host: string): number[] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    octets.push(value);
  }
  return octets;
}

export function isPrivateIpv4(octets: readonly number[]): string | null {
  const [a = 0, b = 0] = octets;
  if (a === 0) return 'this-network';
  if (a === 10) return 'private-10';
  if (a === 127) return 'loopback';
  if (a === 169 && b === 254) return 'link-local-metadata';
  if (a === 172 && b >= 16 && b <= 31) return 'private-172';
  if (a === 192 && b === 168) return 'private-192';
  if (a === 100 && b >= 64 && b <= 127) return 'cgnat';
  if (a === 192 && b === 0 && (octets[2] ?? 0) === 0) return 'ietf-protocol';
  if (a === 198 && (b === 18 || b === 19)) return 'benchmark';
  if (a >= 224) return 'multicast-reserved';
  return null;
}

/** Expand an IPv6 literal into 8 16-bit groups, or null when invalid. */
export function expandIpv6(raw: string): number[] | null {
  let host = raw;
  const zone = host.indexOf('%');
  if (zone >= 0) host = host.slice(0, zone);
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  const halves = host.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (head.length + tail.length);
  if (halves.length === 2 && missing < 0) return null;
  const groups: string[] = halves.length === 2
    ? [...head, ...Array.from({ length: missing }, () => '0'), ...tail]
    : head;
  if (groups.length !== 8) return null;
  const out: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    out.push(parseInt(group, 16));
  }
  return out;
}

export function isPrivateIpv6(groups: readonly number[]): string | null {
  const first = groups[0] ?? 0;
  const allZeroPrefix = groups.slice(0, 5).every((g) => g === 0);
  const embeddedV4 = [((groups[6] ?? 0) >> 8) & 0xff, (groups[6] ?? 0) & 0xff, ((groups[7] ?? 0) >> 8) & 0xff, (groups[7] ?? 0) & 0xff];
  if (allZeroPrefix) {
    if (groups[5] === 0xffff) {
      return isPrivateIpv4(embeddedV4) ?? 'ipv4-mapped';
    }
    if (groups[5] === 0) {
      if (groups[6] === 0 && groups[7] === 1) return 'loopback';
      if (groups[6] === 0 && groups[7] === 0) return 'unspecified';
      return 'ipv4-compatible';
    }
  }
  if ((first & 0xfe00) === 0xfc00) return 'unique-local';
  if ((first & 0xffc0) === 0xfe80) return 'link-local';
  if ((first & 0xff00) === 0xff00) return 'multicast';
  if (first === 0x0064 && (groups[1] ?? 0) === 0xff9b) return 'nat64';
  return null;
}

export interface UrlSafetyResult {
  readonly safe: boolean;
  readonly reason: string;
  readonly hostname: string;
}

/** Classify a URL without throwing ([SEC-8]). */
export function checkUrlSafety(input: string): UrlSafetyResult {
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { safe: false, reason: 'malformed-url', hostname: '' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { safe: false, reason: 'scheme-' + parsed.protocol.replace(':', ''), hostname: parsed.hostname };
  }
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    return { safe: false, reason: 'embedded-credentials', hostname: parsed.hostname };
  }
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (hostname.length === 0) return { safe: false, reason: 'empty-host', hostname };
  if (BLOCKED_HOSTS.has(hostname)) return { safe: false, reason: 'blocked-host', hostname };
  if (hostname.endsWith('.localhost') || hostname.endsWith('.internal') || hostname.endsWith('.local')) {
    return { safe: false, reason: 'internal-tld', hostname };
  }
  const ipv4 = parseIpv4(hostname);
  if (ipv4) {
    const reason = isPrivateIpv4(ipv4);
    return reason ? { safe: false, reason, hostname } : { safe: true, reason: 'public-ipv4', hostname };
  }
  if (hostname.includes(':')) {
    const groups = expandIpv6(hostname);
    if (!groups) return { safe: false, reason: 'malformed-ipv6', hostname };
    const reason = isPrivateIpv6(groups);
    return reason ? { safe: false, reason, hostname } : { safe: true, reason: 'public-ipv6', hostname };
  }
  return { safe: true, reason: 'public-host', hostname };
}

/** Throws {@link SsrfBlockedError} for unsafe URLs ([SEC-8]). */
export function assertSafeExternalUrl(input: string): URL {
  const result = checkUrlSafety(input);
  if (!result.safe) throw new SsrfBlockedError(input, result.reason);
  return new URL(input);
}

/** Safe-URL predicate used for markdown links ([SEC-6]). */
export function isSafeUrl(input: string): boolean {
  if (input.startsWith('#') || input.startsWith('/')) return !input.startsWith('//');
  const result = checkUrlSafety(input);
  return result.safe;
}
