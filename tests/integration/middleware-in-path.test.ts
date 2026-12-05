/**
 * Regression proof that the middleware is in the request path ([SEC-3], [SEC-4]).
 *
 * The guard used to live at the repository root, where Next.js silently ignores it
 * in a `src/` project: every unit test that called a handler directly still passed
 * while the running app enforced nothing. So this test boots the real Next.js
 * server and asserts over HTTP, through the same pipeline a browser or an API
 * client hits.
 *
 * Requests go through `node:http` with `agent: false`: a pooled connection that is
 * still open when the child server dies surfaces later as an unhandled rejection
 * and flakes the whole run, so every socket here is closed by the response end.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const START_TIMEOUT_MS = 180_000;

interface ServerOutput {
  readonly lines: string[];
}

interface RunningServer {
  readonly baseUrl: string;
  readonly output: ServerOutput;
  stop: () => Promise<void>;
}

interface HttpResult {
  readonly status: number;
  readonly headers: http.IncomingHttpHeaders;
  readonly body: string;
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function request(baseUrl: string, pathname: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, baseUrl);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: init.method ?? 'GET',
        headers: { connection: 'close', ...init.headers },
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }),
        );
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    if (init.body !== undefined) req.write(init.body);
    req.end();
  });
}

async function waitForServer(server: RunningServer): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await request(server.baseUrl, '/api/health');
      if (response.status === 200 || response.status === 503) return;
    } catch {
      // Server not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Next.js did not start in time. Output:\n' + server.output.lines.join(''));
}

async function startServer(): Promise<RunningServer> {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-middleware-'));
  const nextBin = path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
  const lines: string[] = [];
  const child: ChildProcess = spawn(process.execPath, [nextBin, 'dev', '-p', String(port)], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      DATA_DIR: dataDir,
      APP_BASE_URL: 'http://127.0.0.1:' + String(port),
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout?.on('data', (chunk: Buffer) => lines.push(chunk.toString()));
  child.stderr?.on('data', (chunk: Buffer) => lines.push(chunk.toString()));
  const server: RunningServer = {
    baseUrl: 'http://127.0.0.1:' + String(port),
    output: { lines },
    stop: async () => {
      const killTree = (force: boolean): Promise<void> =>
        new Promise<void>((resolve) => {
          if (process.platform === 'win32') {
            const args = ['/pid', String(child.pid)];
            if (force) args.push('/T', '/F');
            const killer = spawn('taskkill', args, { stdio: 'ignore', windowsHide: true });
            killer.on('exit', () => resolve());
            killer.on('error', () => resolve());
          } else {
            if (child.exitCode !== null || child.signalCode !== null) {
              resolve();
              return;
            }
            child.kill(force ? 'SIGKILL' : 'SIGTERM');
            child.once('exit', () => resolve());
          }
        });
      // Ask first so the dev server closes its sockets, then make sure.
      await Promise.race([killTree(false), new Promise((resolve) => setTimeout(resolve, 2_000))]);
      await new Promise((resolve) => setTimeout(resolve, 250));
      await killTree(true);
      try {
        fs.rmSync(dataDir, { recursive: true, force: true });
      } catch {
        // Windows keeps LibSQL handles; the temp dir is inside the OS temp root.
      }
    },
  };
  await waitForServer(server);
  return server;
}

describe('SEC-3: the middleware file is where Next.js loads it', () => {
  it('lives at src/middleware.ts and not at the repository root', () => {
    expect(fs.existsSync(path.join(ROOT, 'src', 'middleware.ts'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'middleware.ts'))).toBe(false);
  });

  it('declares a matcher that covers the admin and agent-admin surfaces', async () => {
    const mod = (await import('@/middleware')) as { config: { matcher: string[] } };
    expect(mod.config.matcher).toContain('/admin/:path*');
    expect(mod.config.matcher).toContain('/api/v1/admin/:path*');
    for (const publicPath of ['/projects', '/projects/:path*', '/changelog', '/roadmap']) {
      expect(mod.config.matcher).toContain(publicPath);
    }
    // The catch-all must exist: without it an unknown path never runs the
    // middleware and its 404 response carries no CSP ([SEC-1] 404 gap).
    expect(mod.config.matcher.some((entry) => entry.startsWith('/((?!'))).toBe(true);
  });
});

describe('SEC-3/SEC-4: guards and CSRF are enforced over HTTP', () => {
  let server: RunningServer;

  beforeAll(async () => {
    server = await startServer();
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    if (server) await server.stop();
  });

  it('redirects an anonymous GET /admin to the login page with the return path', async () => {
    const response = await request(server.baseUrl, '/admin');
    expect([302, 307]).toContain(response.status);
    const location = String(response.headers.location ?? '');
    expect(location).toContain('/admin/login');
    // Only the middleware records where the caller was going; the layout guard
    // redirects without it, so this pins the redirect to the middleware.
    expect(location).toContain('next=');
  }, 120_000);

  it('answers an anonymous POST /api/v1/admin/projects with 401 JSON, not a redirect', async () => {
    const url = new URL(server.baseUrl);
    const response = await request(server.baseUrl, '/api/v1/admin/projects', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: server.baseUrl,
        host: url.host,
        'x-requested-with': 'XMLHttpRequest',
      },
      body: JSON.stringify({ name: 'Anonymous attempt', slug: 'anonymous-attempt' }),
    });
    expect(response.status).toBe(401);
    expect(String(response.headers['content-type'] ?? '')).toContain('application/json');
    const body = JSON.parse(response.body) as { ok?: boolean; error?: string | { code?: string } };
    const code = typeof body.error === 'string' ? body.error : body.error?.code;
    expect(code).toBe('unauthenticated');
  }, 120_000);

  it('refuses a state-changing anonymous call without CSRF headers before touching a session', async () => {
    const url = new URL(server.baseUrl);
    const response = await request(server.baseUrl, '/api/v1/admin/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json', host: url.host },
      body: JSON.stringify({ name: 'Anonymous attempt', slug: 'anonymous-attempt' }),
    });
    expect([401, 403]).toContain(response.status);
  }, 120_000);

  // [SEC-4] A server action is a same-origin POST the framework issues, so it
  // cannot carry X-Requested-With. It must pass the Origin/Host rule and nothing
  // more, or every console write form 403s; a request without `next-action` is
  // still held to the full header policy.
  it('separates server-action POSTs from plain cross-site posts', async () => {
    const base = server.baseUrl;
    const origin = new URL(base).origin;
    const bare = await fetch(base + '/admin/login', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'email=a@b.c',
      redirect: 'manual',
    });
    expect([401, 403]).toContain(bare.status);

    const asAction = await fetch(base + '/admin/login', {
      method: 'POST',
      headers: { origin, 'next-action': 'abc123', 'content-type': 'text/plain;charset=UTF-8' },
      body: '[]',
      redirect: 'manual',
    });
    expect([401, 403]).not.toContain(asAction.status);

    const foreignOrigin = await fetch(base + '/admin/login', {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'next-action': 'abc123' },
      body: '[]',
      redirect: 'manual',
    });
    expect([401, 403]).toContain(foreignOrigin.status);
  });
  it('lets a plain public GET through the middleware without a CSRF rejection', async () => {
    for (const publicPath of ['/projects', '/changelog', '/roadmap']) {
      const response = await request(server.baseUrl, publicPath);
      expect(response.status, publicPath + ' must not be refused by the CSRF pre-check').not.toBe(403);
      expect([200, 301, 302, 307, 308, 404]).toContain(response.status);
    }
  }, 120_000);

  it('serves a 404 with the full security-header set, including the CSP ([SEC-1])', async () => {
    // Regression proof for the 404 gap: the middleware matcher used to list
    // only known routes, so an unknown URL never ran the middleware and its
    // 404 response carried no Content-Security-Policy at all.
    const response = await request(server.baseUrl, '/does-not-exist-12345');
    expect(response.status).toBe(404);
    const csp = String(response.headers['content-security-policy'] ?? '');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(String(response.headers['x-frame-options'] ?? '')).toBe('DENY');
    expect(String(response.headers['strict-transport-security'] ?? '')).toContain('max-age=63072000');
    expect(String(response.headers['x-content-type-options'] ?? '')).toBe('nosniff');
    expect(String(response.headers['referrer-policy'] ?? '')).toBe('strict-origin-when-cross-origin');
  }, 120_000);

  it('rewrites a public page to its markdown twin only because the middleware runs', async () => {
    // This is the discriminating probe: without the middleware the same URL
    // renders HTML to every client, because nothing else in the app negotiates.
    const markdown = await request(server.baseUrl, '/projects', { headers: { accept: 'text/markdown' } });
    expect(markdown.status).toBe(200);
    expect(String(markdown.headers['content-type'] ?? '')).toContain('text/markdown');
    expect(markdown.body.trimStart().startsWith('#')).toBe(true);
    const browser = await request(server.baseUrl, '/projects');
    expect(String(browser.headers['content-type'] ?? '')).toContain('text/html');
  }, 120_000);
});
