import { vi } from 'vitest';

/**
 * Points the process-wide singletons at the test database.
 *
 * Route handlers resolve `getDb()` and `getConfig()` lazily; this helper resets
 * both memos and sets DATA_DIR to the harness's temp directory, so a handler can
 * never reach the repository's .data/ database ([CFG-7] zero-env isolation).
 */
export function pointRuntimeAt(dir: string): void {
  process.env.DATA_DIR = dir;
  process.env.APP_BASE_URL = 'http://localhost:3000';
}


/**
 * Request helpers for the auth route tests.
 *
 * The Next runtime gives a handler `cookies()` and `Request`; here the cookie jar
 * is stubbed so a test can present a session cookie without a browser. The
 * secret matches the development fallback in `src/lib/config.ts`, which is what
 * the handlers resolve under vitest.
 */
export const SESSION_SECRET_FOR_TESTS = 'atelier-foundry-development-session-secret-value';

export function jsonRequest(
  path: string,
  body: unknown,
  options: { headers?: Record<string, string>; method?: string; origin?: string } = {},
): Request {
  return new Request((options.origin ?? 'http://localhost:3000') + path, {
    method: options.method ?? 'POST',
    headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
    body: JSON.stringify(body),
  });
}

/** Imports a route module with the cookie jar mock already installed. */
export async function importRoute<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
}

/** Runs `fn` while `cookies()` returns the given jar. */
export async function withCookieJar<T>(jar: Record<string, string>, fn: () => Promise<T>): Promise<T> {
  const store = new Map(Object.entries(jar));
  vi.doMock('next/headers', () => ({
    cookies: async () => ({
      get: (name: string) => (store.has(name) ? { name, value: store.get(name)! } : undefined),
      getAll: () => [...store.entries()].map(([name, value]) => ({ name, value })),
      has: (name: string) => store.has(name),
      set: (name: string, value: string) => store.set(name, value),
      delete: (name: string) => store.delete(name),
    }),
    headers: async () => new Headers(),
  }));
  try {
    return await fn();
  } finally {
    vi.doUnmock('next/headers');
  }
}
