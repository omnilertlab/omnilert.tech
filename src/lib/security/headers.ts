/**
 * Strict security headers ([SEC-1]).
 *
 * Pure builders so the header set can be unit-tested and reused by
 * `next.config.ts` and route handlers.
 */

export interface CspOptions {
  /** Per-request CSP nonce; when provided, `'nonce-...'` replaces `'unsafe-inline'` for scripts. */
  readonly nonce?: string;
  /** Extra connect-src origins (e.g. a live analytics endpoint). */
  readonly connectSrc?: readonly string[];
  /** Adds upgrade-insecure-requests (production only). */
  readonly upgradeInsecure?: boolean;
  /** Report-only mode leaves the enforcing header out. */
  readonly reportOnly?: boolean;
}

export const BASE_CSP = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'unsafe-inline'"],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:'],
  'font-src': ["'self'"],
  'connect-src': ["'self'"],
  'object-src': ["'none'"],
  'frame-ancestors': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
} as const satisfies Record<string, readonly string[]>;

/** Build a Content-Security-Policy header value ([SEC-1]). */
export function buildCsp(options: CspOptions = {}): string {
  const directives: Record<string, readonly string[]> = {};
  for (const [directive, values] of Object.entries(BASE_CSP)) {
    directives[directive] = [...values];
  }
  const scriptSrc = options.nonce ? ["'self'", "'nonce-" + options.nonce + "'", "'strict-dynamic'"] : ["'self'", "'unsafe-inline'"];
  directives['script-src'] = scriptSrc;
  if (options.connectSrc && options.connectSrc.length > 0) {
    directives['connect-src'] = ["'self'", ...options.connectSrc];
  }
  if (options.upgradeInsecure) {
    directives['upgrade-insecure-requests'] = [];
  }
  return Object.entries(directives)
    .map(([directive, values]) => (values.length > 0 ? directive + ' ' + values.join(' ') : directive))
    .join('; ');
}

/** The static header set applied to every response ([SEC-1], [ARC-5]). */
export function securityHeaders(options: CspOptions = {}): Record<string, string> {
  const csp = buildCsp(options);
  return {
    'Content-Security-Policy': csp,
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-DNS-Prefetch-Control': 'off',
  };
}

/** True when `pathname` is a private surface that must never be cached ([SEC-1]). */
export function isPrivatePath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/') || pathname === '/api/v1/admin' || pathname.startsWith('/api/v1/admin/');
}

/** Headers for a single response, adding `Cache-Control: no-store, private` on private paths. */
export function headersForPath(pathname: string, options: CspOptions = {}): Record<string, string> {
  const headers = securityHeaders(options);
  if (isPrivatePath(pathname)) {
    headers['Cache-Control'] = 'no-store, private';
    headers.Pragma = 'no-cache';
  }
  return headers;
}
