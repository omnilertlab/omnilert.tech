/**
 * Typed service errors.
 *
 * Services throw these instead of returning bare strings so callers (and the
 * later HTTP layer) can map them to status codes, while transactions still roll
 * back because the throw escapes `withTransaction` ([DB-5]).
 */

export type ServiceErrorCode =
  | 'not_found'
  | 'validation'
  | 'conflict'
  | 'illegal_transition'
  | 'forbidden'
  | 'precondition';

export class ServiceError extends Error {
  readonly code: ServiceErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: ServiceErrorCode, message: string, details: Readonly<Record<string, unknown>> = {}) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    this.details = details;
  }
}

export function notFound(entity: string, key: string): ServiceError {
  return new ServiceError('not_found', entity + ' not found: ' + key, { entity, key });
}

export function validationError(message: string, details: Readonly<Record<string, unknown>> = {}): ServiceError {
  return new ServiceError('validation', message, details);
}

export function conflict(message: string, details: Readonly<Record<string, unknown>> = {}): ServiceError {
  return new ServiceError('conflict', message, details);
}

export function illegalTransition(from: string, to: string, allowed: readonly string[]): ServiceError {
  return new ServiceError(
    'illegal_transition',
    'illegal transition ' + from + ' -> ' + to,
    { from, to, allowed },
  );
}

/** True when an unknown thrown value is a `ServiceError`. */
export function isServiceError(value: unknown): value is ServiceError {
  return value instanceof ServiceError;
}
