import { NextResponse, type NextRequest } from 'next/server';

import { CSP_NONCE_HEADER, documentCsp } from '@/lib/security/headers';

/**
 * Route protection ([SEC-3], [SEC-4], [ADM-18]) and the document CSP ([AUD-SEC-2]).
 *
 * Runs on the Edge runtime, so it cannot open the database: it checks only that a
 * session cookie is present and that a state-changing request passes the cheap
 * half of the CSRF policy (Origin/Host match plus X-Requested-With). The
 * authoritative check - session validity, revocation, role and capability - runs
 * in the route handler or the admin guard layout.
 *
 * /admin/** redirects anonymous callers to /admin/login; a missing cookie on an
 * /api/v1/admin/** call gets a 401 JSON body instead, because API clients cannot
 * follow a login redirect.
 *
 * Every rendered document also gets a strict nonce-based CSP: the nonce is
 * generated per request, sent to Next.js in the CSP *request* header so the
 * framework's own bootstrap scripts are nonced automatically, and set on the
 * response for the browser. Server components read `x-csp-nonce` to nonce their
 * hand-written script tags (the JSON-LD blocks). There is deliberately no
 * `unsafe-inline` anywhere - see lib/security/headers.ts.
 */

export const config = {
  // Admin and agent-admin protection, the public pages that have a markdown
  // twin ([AGT-5]), and every remaining rendered document route (they all need
  // the nonce CSP). Static assets, image routes and the markdown twins carry no
  // scripts, so they stay outside the matcher.
  //
  // The catch-all at the end covers every other rendered path INCLUDING unknown
  // paths: without it an unmatched URL never ran the middleware, so its 404
  // response carried no CSP at all ([SEC-1] 404 gap). It excludes the static
  // asset prefixes, all /api/ routes (covered above, or intentionally
  // middleware-free - /api/health is the dev-server readiness probe), the
  // favicon, and file-extension URLs, so those keep the previous behaviour.
  // Negative lookahead is the documented Next.js matcher form.
  matcher: [
    '/',
    '/about',
    '/accessibility',
    '/admin/:path*',
    '/api/v1/admin/:path*',
    '/changelog',
    '/disclosures',
    '/division/:path*',
    '/docs',
    '/docs/:path*',
    '/ecosystem',
    '/privacy/:path*',
    '/projects',
    '/projects/:path*',
    '/roadmap',
    '/search',
    '/status',
    '/terms',
    '/tools/:path*',
    // Path-to-regexp's :path* does not match through a dot, so the guide twins
    // need their own entry ([PUB-15]).
    '/docs/:slug.md',
    '/((?!_next/static|_next/image|api/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|map|txt|xml|json|webmanifest)).*)',
  ],
};

/**
 * Markdown twin for a public page ([AGT-5]). Returns null when the page has no
 * markdown route, so the caller falls through to the HTML rendering.
 */
function markdownTwin(pathname: string): string | null {
  if (pathname === '/') return '/llms.txt';
  if (pathname === '/projects') return '/projects.md';
  if (pathname === '/changelog') return '/changelog.md';
  if (pathname === '/roadmap') return '/roadmap.md';
  if (/^\/projects\/[^/]+$/.test(pathname)) return pathname + '.md';

  return null;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function hostOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith('/api/');

  // Per-request nonce for the document CSP ([AUD-SEC-2]). The CSP goes on both
  // the request headers (Next.js reads it there to nonce its own bootstrap
  // scripts) and the response the browser receives. The nonce reaches server
  // components through `x-csp-nonce` so their script tags carry it too. The
  // dev server needs the documented script-src relaxation - see
  // lib/security/headers.ts - and with it the nonce must go entirely: the dev
  // CSP allows 'unsafe-inline' (so the nonce protects nothing) and a per-request
  // nonce would drift between the document and the RSC payloads dev fetches
  // separately, poisoning hydration with attribute mismatches. Production stays
  // strict and single-nonce-per-document (the payload is inlined).
  const isDev = process.env.NODE_ENV !== 'production';
  const nonce = crypto.randomUUID();
  const csp = documentCsp(nonce, { dev: isDev });
  const documentRequest = { headers: withCspRequestHeaders(request, csp, isDev ? null : nonce) };
  const respond = (response: NextResponse): NextResponse => {
    response.headers.set('Content-Security-Policy', csp);
    return response;
  };

  // Twins are reachable two ways ([AGT-5]):
  //  - a client that asks for markdown (Accept or x-agent-client) gets markdown from
  //    the page URL it already links to, so agent links stay canonical;
  //  - a ".md" URL always means markdown, because a browser pasting that URL sends
  //    text/html and would otherwise be handed the HTML page ([PUB-15]).
  // A browser requesting the page URL with text/html gets the page, which is what
  // [PUB-5] caught: the twin rewrite used to answer the plain URL in markdown.
  const explicitMarkdown = pathname.endsWith('.md');
  // The catch-all that serves guide twins lives under /docs/twin; rewriting it again
  // would loop, so its own URLs are left alone.
  const isTwinRoute = pathname.startsWith('/docs/twin/');

  // Dedicated single-project .md twin ([AGT-5], [AGT-6]) routes around App Router dynamic page collision.
  const projectMd = /^\/projects\/([^/]+)\.md$/.exec(pathname);
  if (projectMd && projectMd[1]) {
    const slug = projectMd[1];
    const url = request.nextUrl.clone();
    url.pathname = '/md/project';
    url.search = '?slug=' + encodeURIComponent(slug);
    const requestHeaders = withCspRequestHeaders(request, csp, nonce);
    requestHeaders.set('x-project-slug', slug);
    return respond(NextResponse.rewrite(url, { request: { headers: requestHeaders } }));
  }


  // A project doc twin is answered here ([PUB-5], [AGT-5]).
  //
  // App Router normalised "app/projects/[slug]/docs/[docSlug].md/route.ts" to the same
  // path as the reader page, so the route handler shadowed the page and the page
  // component never ran. That literal route is gone; this branch is the twin, and a
  // plain page request falls through untouched to the page.
  // A project documentation page is also reachable as markdown from its own URL
  // when a client asks for it ([AGT-5], [PUB-5]); a browser asking for HTML gets
  // the reader page untouched.
  const projectDocPath = /^\/projects\/([^/]+)\/docs\/([^/]+?)(\.md)?$/.exec(pathname);
  if (projectDocPath?.[1] !== undefined && projectDocPath[2] !== undefined
    && (request.method === 'GET' || request.method === 'HEAD')) {
    const explicitTwin = projectDocPath[3] === '.md';
    const wantsMarkdownDoc = (request.headers.get('accept') ?? '').includes('text/markdown')
      || request.headers.get('x-agent-client') === 'true';
    if (explicitTwin || wantsMarkdownDoc) {
      const twinUrl = request.nextUrl.clone();
      twinUrl.pathname = '/md/project-doc/' + projectDocPath[1] + '/' + projectDocPath[2];
      twinUrl.search = '';
      return respond(NextResponse.rewrite(twinUrl, { request: documentRequest }));
    }
  }

  // Content negotiation for agents ([AGT-5]): the page URL serves HTML to a browser
  // and markdown to a client that asks for it, so agent links stay canonical.
  // A project documentation page is excluded from negotiation by the guard below:
  // its HTML is the reader-facing page, and the twin lives on the ".md" URL.
  const accept = request.headers.get('accept') ?? '';
  const agentClient = request.headers.get('x-agent-client') === 'true';
  const wantsMarkdown = accept.includes('text/markdown') || agentClient;
  if ((wantsMarkdown || explicitMarkdown) && (request.method === 'GET' || request.method === 'HEAD')
    && !/^\/projects\/[^/]+\/docs\/[^/]+$/.test(pathname)) {
    const singleProject = /^\/projects\/([^/]+)$/.exec(pathname);
    if (singleProject && singleProject[1]) {
      const slug = singleProject[1];
      const url = request.nextUrl.clone();
      url.pathname = '/md/project';
      url.search = '?slug=' + encodeURIComponent(slug);
      const requestHeaders = withCspRequestHeaders(request, csp, nonce);
      requestHeaders.set('x-project-slug', slug);
      return respond(NextResponse.rewrite(url, { request: { headers: requestHeaders } }));
    }
    // A guide twin is a catch-all route, because Next strips the trailing ".md"
    // from a dynamic segment's value, so a `[slug].md` route matches nothing ([PUB-15]).
    if (!isTwinRoute && /^\/docs\/[^/]+\.md$/.test(pathname)) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = '/docs/twin' + pathname;
      // The catch-all route needs the literal segment name, and path-to-regexp has
      // already stripped the ".md" from the parameter by the time the handler runs.
      const requestHeaders = withCspRequestHeaders(request, csp, nonce);
      requestHeaders.set('x-twin-segment', pathname.slice('/docs/'.length));
      return respond(NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } }));
    }
    const twin = markdownTwin(explicitMarkdown ? pathname.replace(/\.md$/, '') : pathname);
    if (twin) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = twin;
      rewriteUrl.search = '';
      return respond(NextResponse.rewrite(rewriteUrl, { request: documentRequest }));
    }
  }

  // CSRF pre-check for cookie-authenticated state changes ([SEC-4], [ADM-6], [ADM-17]).
  //
  // A Next.js server action is a POST from the same origin that cannot carry a
  // custom header: the framework owns the fetch. Those requests are identified by
  // the `next-action` header they always send, and are held to the Origin/Host
  // rule alone, which is what actually stops a cross-site form post. Everything
  // else - API clients, plain browser forms - still needs X-Requested-With, so a
  // silently failing cross-site form cannot ride the exemption.
  if (!SAFE_METHODS.has(request.method) && !request.headers.get('authorization')) {
    const expectedHost = (request.headers.get('host') ?? '').toLowerCase();
    const originHost = hostOf(request.headers.get('origin')) ?? hostOf(request.headers.get('referer'));
    const requestedWith = (request.headers.get('x-requested-with') ?? '').toLowerCase();
    const isServerAction = request.headers.has('next-action');
    const hostOk = Boolean(originHost) && originHost === expectedHost;
    const headerOk = isServerAction || requestedWith === 'xmlhttprequest';
    if (!hostOk || !headerOk) {
      return respond(isApi
        ? NextResponse.json({ ok: false, error: 'csrf_failed' }, { status: 403 })
        : new NextResponse('Forbidden', { status: 403 }));
    }
  }

  const hasSession = Boolean(request.cookies.get('foundry_session')?.value);
  if (hasSession) return respond(NextResponse.next({ request: documentRequest }));

  // The login page and the auth API are reachable without a session.
  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/') || pathname.startsWith('/api/auth/')) {
    return respond(NextResponse.next({ request: documentRequest }));
  }

  if (isApi) {
    return respond(NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 }));
  }

  // Public pages run through this middleware only for markdown negotiation, so
  // an anonymous visitor must never be redirected to the console from them.
  if (!pathname.startsWith('/admin')) return respond(NextResponse.next({ request: documentRequest }));

  const loginUrl = new URL('/admin/login', request.url);
  loginUrl.searchParams.set('next', pathname + search);
  return respond(NextResponse.redirect(loginUrl));
}

/** Clones the request headers and adds the CSP plus nonce for server components. */
function withCspRequestHeaders(request: NextRequest, csp: string, nonce: string | null): Headers {
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', csp);
  if (nonce !== null) headers.set(CSP_NONCE_HEADER, nonce);
  return headers;
}