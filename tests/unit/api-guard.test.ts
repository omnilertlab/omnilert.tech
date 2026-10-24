/**
 * [SEC-12]: the shared HTTP guard rejects hostile input before a handler sees it.
 *
 * These are the shapes an attacker sends on purpose - prototype keys, deep
 * nesting, oversized and malformed bodies - plus the HTTP method and error
 * envelope every route inherits from `src/lib/api.ts`.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ApiError,
  FORBIDDEN_KEYS,
  MAX_API_BODY_DEPTH,
  MAX_API_BODY_BYTES,
  MAX_API_OBJECT_KEYS,
  PROBLEM_CONTENT_TYPE,
  apiErrorResponse,
  apiOk,
  assertSafePayload,
  methodNotAllowed,
  problem,
  readJsonBody,
  requestIdOf,
} from '@/lib/api';

const schema = z.object({ name: z.string().min(1) }).strict();

function jsonRequest(body: string, init: { headers?: Record<string, string> } = {}): Request {
  return new Request('http://localhost:3000/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...init.headers },
    body,
  });
}

async function readError(request: Request): Promise<ApiError> {
  try {
    await readJsonBody(request, schema, { requestId: 'req-1' });
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('expected readJsonBody to throw');
}

describe('[SEC-12] hostile JSON shapes', () => {
  it('rejects every prototype-pollution key at any depth', async () => {
    for (const key of FORBIDDEN_KEYS) {
      const nested = JSON.stringify({ name: 'ok', wrapper: { [key]: { polluted: true } } });
      const error = await readError(jsonRequest(nested));
      expect(error.status).toBe(400);
      expect(error.code).toBe('forbidden_key');
      expect(error.message).toContain(key);
    }
  });

  it('catches an escaped prototype key, not just the literal text', async () => {
    const escaped = '{"name":"ok","\\u005f\\u005fproto__":{"polluted":true}}';
    const error = await readError(jsonRequest(escaped));
    expect(error.code).toBe('forbidden_key');
  });

  it('rejects nesting deeper than the documented limit', async () => {
    let value: unknown = 'leaf';
    for (let depth = 0; depth <= MAX_API_BODY_DEPTH; depth += 1) value = { child: value };
    const error = await readError(jsonRequest(JSON.stringify({ name: 'ok', deep: value })));
    expect(error.status).toBe(400);
    expect(error.code).toBe('payload_too_deep');
    expect(MAX_API_BODY_DEPTH).toBeLessThanOrEqual(16);
  });

  it('rejects an object with too many keys', async () => {
    const wide: Record<string, number | string> = { name: 'ok' };
    for (let index = 0; index < MAX_API_OBJECT_KEYS + 5; index += 1) wide['k' + String(index)] = index;
    const error = await readError(jsonRequest(JSON.stringify(wide)));
    expect(error.code).toBe('payload_too_wide');
  });

  it('rejects an oversized body by declared length and by actual length', async () => {
    const declared = await readError(
      jsonRequest('{"name":"ok"}', { headers: { 'content-length': String(2 * 1024 * 1024) } }),
    );
    expect(declared.status).toBe(413);
    expect(declared.code).toBe('payload_too_large');
    const padded = '{"name":"' + 'a'.repeat(MAX_API_BODY_BYTES) + '"}';
    const actual = await readError(jsonRequest(padded));
    expect(actual.status).toBe(413);
    expect(actual.code).toBe('payload_too_large');
  });

  it('rejects a null byte, malformed JSON and schema violations distinctly', async () => {
    const nul = await readError(jsonRequest('{"name":"ok\u0000"}'));
    expect(nul.code).toBe('invalid_body');
    const malformed = await readError(jsonRequest('{not json'));
    expect(malformed.code).toBe('invalid_json');
    const wrong = await readError(jsonRequest(JSON.stringify({ name: 42 })));
    expect(wrong.status).toBe(422);
    expect(wrong.code).toBe('validation_failed');
    expect(wrong.details?.issues).toBeDefined();
  });

  it('accepts a well-formed body', async () => {
    const value = await readJsonBody(jsonRequest('{"name":"Atlas Grid"}'), schema, { requestId: 'req-2' });
    expect(value).toEqual({ name: 'Atlas Grid' });
  });

  it('walks arrays without recursion surprises', () => {
    expect(() => assertSafePayload({ items: [{ a: 1 }, { b: 2 }] })).not.toThrow();
  });
});

describe('[SEC-12] envelopes and method guard', () => {
  it('serves every failure as application/problem+json with a request id', async () => {
    const response = problem(400, 'bad_request', 'Nope', { requestId: 'req-3' });
    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toBe(PROBLEM_CONTENT_TYPE + '; charset=utf-8');
    expect(response.headers.get('cache-control')).toContain('no-store');
    const body = (await response.json()) as { error: { code: string; requestId: string; message: string } };
    expect(body.error).toEqual({ code: 'bad_request', message: 'Nope', requestId: 'req-3' });
  });

  it('translates a thrown ApiError and hides unexpected failures', async () => {
    const known = apiErrorResponse(new ApiError(409, 'conflict', 'Already exists'), 'req-4');
    expect(known.status).toBe(409);
    expect(((await known.json()) as { error: { code: string } }).error.code).toBe('conflict');
    const unknown = apiErrorResponse(new Error('database password is hunter2'), 'req-5');
    expect(unknown.status).toBe(500);
    expect(await unknown.text()).not.toContain('hunter2');
  });

  it('answers 405 with an Allow header', async () => {
    const response = methodNotAllowed(['GET', 'POST'], 'req-6');
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET, POST');
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('method_not_allowed');
  });

  it('marks success as { ok: true } and private by default', async () => {
    const response = apiOk({ project: 'atlas-grid' }, { requestId: 'req-7' });
    expect(response.headers.get('cache-control')).toContain('private');
    expect(response.headers.get('x-request-id')).toBe('req-7');
    expect(await response.json()).toEqual({ ok: true, project: 'atlas-grid' });
    const anonymous = apiOk({ items: [] }, { cacheable: true });
    expect(anonymous.headers.get('cache-control')).toContain('public');
  });

  it('reuses a well-formed request id and replaces a hostile one', () => {
    const good = new Request('http://localhost:3000/api/test', { headers: { 'x-request-id': 'trace-1234' } });
    expect(requestIdOf(good)).toBe('trace-1234');
    const hostile = new Request('http://localhost:3000/api/test', { headers: { 'x-request-id': 'bad id with spaces' } });
    expect(requestIdOf(hostile)).not.toBe('bad id with spaces');
    expect(requestIdOf(hostile).length).toBeGreaterThanOrEqual(16);
  });
});