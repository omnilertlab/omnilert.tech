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
  'frame-src': ["'none'"],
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

/**
 * The strict nonce-based CSP for rendered HTML documents ([AUD-SEC-2]).
 *
 * Unlike {@link buildCsp} there is no `unsafe-inline` fallback: the middleware
 * generates a per-request nonce and hands it to Next.js through the CSP request
 * header, so the framework's own bootstrap scripts are nonced automatically and
 * hand-written script tags (the JSON-LD blocks) receive the same nonce from
 * `x-csp-nonce`. Inline style attributes are not permitted either - dynamic
 * bars are drawn as SVG presentation attributes instead, which CSP does not
 * govern ([AUD-SEC-2] "CSP must not break any page", proven by the browser
 * crawl). Request-scoped, so no caching layer may serve it cross-request.
 *
 * `dev` switches to the official Next.js development CSP shape: react-refresh
 * evaluates strings (`unsafe-eval`), the dev bootstrap runs inline scripts the
 * framework does not nonce, and dev CSS is injected as <style> elements - so
 * dev needs `'unsafe-eval'` plus `'unsafe-inline'` in script-src and
 * `'unsafe-inline'` in style-src, WITHOUT the nonce: CSP3 ignores
 * `'unsafe-inline'` whenever a nonce or hash is present in the same list, so
 * the nonce must go for the relaxation to take effect. Without this the dev
 * server never hydrates and every interactive admin test dies. The production
 * build needs none of it and stays strict - that is the header the A8 gate
 * probes ([AUD-SEC-2] "no unsafe-inline or unsafe-eval unless documented";
 * documented here and in DECISIONS.md).
 */
export function documentCsp(nonce: string, options: { dev?: boolean } = {}): string {
  if (options.dev) {
    return [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "frame-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ');
  }
  return [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

/** Request header the middleware uses to hand the nonce to server components. */
export const CSP_NONCE_HEADER = 'x-csp-nonce';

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
