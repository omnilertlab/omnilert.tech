/**
 * Constraint-error detection for the webhook ledger ([WHK-3], [WHK-5]).
 *
 * Exactly-once delivery leans on the `(webhook_id, idempotency_key)` unique
 * index: a losing racer catches the insert conflict and answers "already
 * delivered" instead of writing twice. The error shape depends on the driver
 * stack - drizzle <= 0.39 surfaced the SQLite message directly on
 * `error.message`, while drizzle >= 0.45 wraps it in a "Failed query" error
 * with the real `SQLITE_CONSTRAINT_*` code and message nested down the `cause`
 * chain (LibsqlError -> SqliteError). Detection therefore walks the chain and
 * accepts either form.
 */

/** Maximum `cause` hops to inspect; the observed drizzle chain is three deep. */
const MAX_CAUSE_DEPTH = 8;

/** Matches the same breadth the original `error.message` check did. */
const CONSTRAINT_MESSAGE = /UNIQUE|constraint/i;
/** LibSQL/SQLite constraint codes: SQLITE_CONSTRAINT, SQLITE_CONSTRAINT_UNIQUE, ... */
const CONSTRAINT_CODE = /^SQLITE_CONSTRAINT(?:_|$)/;

/** True when the error (or anything in its `cause` chain) is a constraint violation. */
export function isUniqueConstraintError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (current === null || typeof current !== 'object') return false;
    const candidate = current as { message?: unknown; code?: unknown; cause?: unknown };
    if (typeof candidate.code === 'string' && CONSTRAINT_CODE.test(candidate.code)) return true;
    if (typeof candidate.message === 'string' && CONSTRAINT_MESSAGE.test(candidate.message)) return true;
    current = candidate.cause;
    if (current === undefined || current === null) return false;
  }
  return false;
}
