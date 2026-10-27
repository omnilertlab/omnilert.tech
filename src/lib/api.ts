/** [API-1] REST API response envelopes and error serialization */
import 'server-only';
import { randomBytes } from 'node:crypto';
import type { ZodType } from 'zod';
import { isPrivatePath } from '@/lib/security/headers';

/**
 * Shared HTTP primitives for every JSON route ([AGT-11], [SEC-12]).
 *
 * Two rules are enforced here once so no handler has to remember them:
 *
 *  1. every failure is the same envelope - `{ error: { code, message, details?, requestId } }`
 *     served as `application/problem+json` - and never an HTML error page;
 *  2. request bodies are read through {@link readJsonBody}, which rejects the
 *     hostile shapes the brief names before any handler sees them: prototype
 *     pollution keys, excessive nesting, oversized payloads and null bytes.
 */

/** Media type of every error body ([AGT-11]). */
export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

/** Largest JSON body the API accepts, in bytes ([SEC-12]). */
export const MAX_API_BODY_BYTES = 64 * 1024;

/** Deepest JSON nesting the API accepts ([SEC-12]). */
export const MAX_API_BODY_DEPTH = 8;

/** Largest number of keys the API accepts in one object ([SEC-12]). */
export const MAX_API_OBJECT_KEYS = 200;

/** Keys that would let a caller reach the prototype chain ([SEC-12]). */
export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

/** Error shape returned by every handler in this module. */
export interface ProblemBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly details?: Record<string, unknown>;
    readonly requestId: string;
  };
}

/** Successful response shape: `{ ok: true, ...body }`. */
export type ApiSuccess<T extends Record<string, unknown>> = { readonly ok: true } & T;

/** Raised by the helpers below; handlers translate it with {@link apiErrorResponse}. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** True when a value is a plain record worth walking. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Rejects the hostile JSON shapes described in [SEC-12].
 *
 * Depth, node count and key names are all checked on the parsed value rather
 * than on the raw text, so an escaped `\\u005f\\u005fproto\\u005f\\u005f` key is caught too.
 */
export function assertSafePayload(value: unknown, depth = 0, budget = { nodes: 0 }): void {
  budget.nodes += 1;
  if (budget.nodes > 5000) throw new ApiError(413, 'payload_too_large', 'Payload has too many nodes');
  if (depth > MAX_API_BODY_DEPTH) throw new ApiError(400, 'payload_too_deep', 'Payload nests deeper than ' + String(MAX_API_BODY_DEPTH));
  if (Array.isArray(value)) {
    for (const item of value) assertSafePayload(item, depth + 1, budget);
    return;
  }
  if (isRecord(value)) {
    const keys = Object.keys(value);
    if (keys.length > MAX_API_OBJECT_KEYS) throw new ApiError(400, 'payload_too_wide', 'Object has too many keys');
    for (const key of keys) {
      if (FORBIDDEN_KEYS.has(key)) throw new ApiError(400, 'forbidden_key', 'Forbidden key: ' + key);
      assertSafePayload(value[key], depth + 1, budget);
    }
  }
}

/** A request id for correlation: reused from the proxy when present ([SEC-12]). */
export function requestIdOf(request: Request): string {
  const supplied = request.headers.get('x-request-id');
  if (supplied && /^[A-Za-z0-9._-]{8,64}$/.test(supplied)) return supplied;
  return randomBytes(8).toString('hex');
}

/** Builds the problem+json response body ([AGT-11]). */
export function problemBody(code: string, message: string, requestId: string, details?: Record<string, unknown>): ProblemBody {
  return { error: { code, message, ...(details ? { details } : {}), requestId } };
}

/** Error response with the shared envelope and no-store caching ([AGT-11], [SEC-1]). */
export function problem(
  status: number,
  code: string,
  message: string,
  options: { requestId?: string; details?: Record<string, unknown>; headers?: Record<string, string> } = {},
): Response {
  const body = problemBody(code, message, options.requestId ?? randomBytes(8).toString('hex'), options.details);
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': PROBLEM_CONTENT_TYPE + '; charset=utf-8',
      'Cache-Control': 'no-store, private',
      ...options.headers,
    },
  });
}

/** Translates an {@link ApiError} (or a ZodError-wrapped one) into a response. */
export function apiErrorResponse(error: unknown, requestId: string): Response {
  if (error instanceof ApiError) {
    return problem(error.status, error.code, error.message, { requestId, ...(error.details ? { details: error.details } : {}) });
  }
  return problem(500, 'internal_error', 'Unexpected server error', { requestId });
}

/** Success response; `private` responses are never cached ([SEC-1]). */
export function apiOk<T extends Record<string, unknown>>(body: T, options: { status?: number; requestId?: string; headers?: Record<string, string>; cacheable?: boolean } = {}): Response {
  const payload: ApiSuccess<T> = { ok: true, ...body };
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': options.cacheable ? 'public, max-age=60, s-maxage=300' : 'no-store, private',
    ...options.headers,
  };
  if (options.requestId) headers['X-Request-Id'] = options.requestId;
  return new Response(JSON.stringify(payload), { status: options.status ?? 200, headers });
}

/** 405 with the required `Allow` header ([SEC-12]). */
export function methodNotAllowed(allowed: readonly string[], requestId: string): Response {
  return problem(405, 'method_not_allowed', 'Method not allowed', {
    requestId,
    headers: { Allow: allowed.join(', ') },
  });
}

/** Reads and validates a JSON body, mapping every failure onto [SEC-12] codes. */
export async function readJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
  options: { maxBytes?: number; requestId: string },
): Promise<T> {
  const maxBytes = options.maxBytes ?? MAX_API_BODY_BYTES;
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ApiError(413, 'payload_too_large', 'Body exceeds ' + String(maxBytes) + ' bytes');
  }
  const raw = await request.text();
  if (raw.length > maxBytes) throw new ApiError(413, 'payload_too_large', 'Body exceeds ' + String(maxBytes) + ' bytes');
  if (raw.includes('\u0000')) throw new ApiError(400, 'invalid_body', 'Body contains a null byte');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'invalid_json', 'Body is not valid JSON');
  }
  assertSafePayload(parsed);
  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new ApiError(422, 'validation_failed', 'Body failed validation', {
      issues: result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
  }
  return result.data;
}

/** Applies the correct cache policy for a pathname ([SEC-1]). */
export function withCachePolicy(response: Response, pathname: string): Response {
  if (!isPrivatePath(pathname)) return response;
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store, private');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
