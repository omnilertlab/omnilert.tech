import { NextResponse, type NextRequest } from 'next/server';

/**
 * Route protection ([SEC-3], [SEC-4], [ADM-18]).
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
 */

export const config = {
  matcher: ['/admin/:path*', '/api/v1/admin/:path*'],
};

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

  // CSRF pre-check for cookie-authenticated state changes ([SEC-4]).
  if (!SAFE_METHODS.has(request.method) && !request.headers.get('authorization')) {
    const expectedHost = (request.headers.get('host') ?? '').toLowerCase();
    const originHost = hostOf(request.headers.get('origin')) ?? hostOf(request.headers.get('referer'));
    const requestedWith = (request.headers.get('x-requested-with') ?? '').toLowerCase();
    if (!originHost || originHost !== expectedHost || requestedWith !== 'xmlhttprequest') {
      return isApi
        ? NextResponse.json({ ok: false, error: 'csrf_failed' }, { status: 403 })
        : new NextResponse('Forbidden', { status: 403 });
    }
  }

  const hasSession = Boolean(request.cookies.get('foundry_session')?.value);
  if (hasSession) return NextResponse.next();

  // The login page and the auth API are reachable without a session.
  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/') || pathname.startsWith('/api/auth/')) {
    return NextResponse.next();
  }

  if (isApi) {
    return NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 });
  }

  const loginUrl = new URL('/admin/login', request.url);
  loginUrl.searchParams.set('next', pathname + search);
  return NextResponse.redirect(loginUrl);
}
