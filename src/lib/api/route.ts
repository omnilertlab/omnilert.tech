import 'server-only';
import { apiErrorResponse, methodNotAllowed, problem, requestIdOf } from '@/lib/api';
import { ensureBootstrap } from '@/lib/db/bootstrap';
import { ForbiddenError, MissingScopeError, UnauthenticatedError } from '@/lib/auth/current';
import { BudgetExceededError } from '@/lib/ai/cost';
import { WebhookVerificationError } from '@/lib/github/verify';
import { OutputValidationError } from '@/lib/ai/repair';
import { AiRequestError } from '@/lib/ai/run';

/**
 * Route wrapper for every JSON API handler in the platform ([AGT-11], [SEC-12]).
 *
 * It owns three things so no handler has to remember them:
 *   1. first-request bootstrap, so a cold clone's first API call works ([DB-2]),
 *   2. one error envelope - `{ error: { code, message, details?, requestId } }` -
 *      with a status that matches the failure rather than a blanket 500,
 *   3. a 405 with the `Allow` header for a method the path does not implement.
 *
 * A handler returns a `Response`; anything thrown is translated here.
 */

export interface RouteContext {
  readonly request: Request;
  readonly requestId: string;
  /** Dynamic segments, already awaited (Next 15 hands the handler a promise). */
  readonly params: Record<string, string>;
}

export type RouteHandler = (context: RouteContext) => Promise<Response>;

export interface RouteOptions {
  /** Methods this path answers; the wrapper emits 405 for the rest. */
  readonly methods?: readonly string[];
  /** Skip the disabled-feature refusal (health and discovery must stay reachable). */
  readonly skipBootstrap?: boolean;
}

/**
 * Recognises the anonymous-caller refusal even across module instances.
 *
 * `requireAuth` throws `UnauthenticatedError`, but a route handler and this
 * wrapper can be loaded as two module instances (the test harness resets the
 * module registry between suites), and then `instanceof` is false for an error
 * that is perfectly well-formed. The class co-operatively identifies itself with
 * `status = 401` and `name = 'UnauthenticatedError'`, so those two facts are
 * honoured as a fallback and an anonymous API call can never fall through to a
 * 500 - which is what happened before this guard existed.
 */
function isUnauthenticatedLike(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'UnauthenticatedError' && (error as { status?: number }).status === 401;
}

function translate(error: unknown, requestId: string): Response {
  if (error instanceof MissingScopeError) {
    return problem(403, 'insufficient_scope', error.message, { requestId, details: { scope: error.scope } });
  }
  if (isUnauthenticatedLike(error)) return problem(401, 'unauthenticated', 'This endpoint needs an authenticated caller', { requestId });
  if (error instanceof ForbiddenError) return problem(403, 'forbidden', error.message, { requestId });
  if (error instanceof UnauthenticatedError) return problem(401, 'unauthenticated', error.message, { requestId });
  if (error instanceof BudgetExceededError) {
    return problem(429, error.code, 'AI daily budget exhausted for this studio', {
      requestId,
      details: { spentUsd: error.spentUsd, budgetUsd: error.budgetUsd, estimatedUsd: error.estimatedUsd },
    });
  }
  if (error instanceof WebhookVerificationError) {
    return problem(401, error.code, 'Webhook signature could not be verified', { requestId });
  }
  if (error instanceof AiRequestError) {
    return problem(422, error.code, 'AI input failed validation', { requestId, details: { issues: error.issues } });
  }
  if (error instanceof OutputValidationError) {
    return problem(502, 'invalid_ai_output', 'The model did not return usable structured output', { requestId });
  }
  return apiErrorResponse(error, requestId);
}

/** Awaits Next's `{ params: Promise<...> }` second argument. */
async function resolveParams(context: unknown): Promise<Record<string, string>> {
  if (typeof context !== 'object' || context === null) return {};
  const raw = (context as { params?: unknown }).params;
  if (raw === undefined) return {};
  const resolved = await (raw as Promise<unknown>);
  if (typeof resolved !== 'object' || resolved === null) return {};
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(resolved as Record<string, unknown>)) {
    if (typeof value === 'string') params[key] = value;
    else if (Array.isArray(value)) params[key] = value.map((entry) => String(entry)).join('/');
  }
  return params;
}

/** Wraps a handler with bootstrap, envelope translation and method guarding. */
export function route(handler: RouteHandler, options: RouteOptions = {}) {
  return async (request: Request, ...rest: unknown[]): Promise<Response> => {
    const requestId = requestIdOf(request);
    if (options.methods && !options.methods.includes(request.method.toUpperCase())) {
      return methodNotAllowed(options.methods, requestId);
    }
    try {
      if (!options.skipBootstrap) await ensureBootstrap();
      const response = await handler({ request, requestId, params: await resolveParams(rest[0]) });
      response.headers.set('X-Request-Id', requestId);
      return response;
    } catch (error) {
      const response = translate(error, requestId);
      response.headers.set('X-Request-Id', requestId);
      return response;
    }
  };
}
