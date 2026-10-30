/**
 * Regression proof for the exactly-once conflict detection ([WHK-3], [WHK-5],
 * finding FND-001).
 *
 * The drizzle 0.45 upgrade changed the shape of SQLite constraint errors:
 * the top-level error is a generic "Failed query: insert ..." wrapper and the
 * real `SQLITE_CONSTRAINT_*` code and message sit down the `cause` chain
 * (LibsqlError -> SqliteError). `isUniqueConstraintError` must recognise both
 * the old flat shape and the new wrapped shape, and nothing else.
 */
import { describe, expect, it } from 'vitest';
import { isUniqueConstraintError } from '@/lib/webhooks/errors';

/** The pre-0.45 shape: the SQLite text sits directly on error.message. */
function flatUnique(): Error {
  return new Error('UNIQUE constraint failed: webhook_deliveries.webhook_id, webhook_deliveries.idempotency_key');
}

/** The observed 0.45 shape (probe evidence): wrapper -> LibsqlError -> SqliteError. */
function wrappedUnique(): Error {
  const sqlite = new Error('UNIQUE constraint failed: webhook_deliveries.webhook_id, webhook_deliveries.idempotency_key') as Error & { code?: string };
  sqlite.code = 'SQLITE_CONSTRAINT_UNIQUE';
  const libsql = new Error('SQLITE_CONSTRAINT_UNIQUE: UNIQUE constraint failed: webhook_deliveries.webhook_id, webhook_deliveries.idempotency_key', { cause: sqlite }) as Error & { code?: string };
  libsql.code = 'SQLITE_CONSTRAINT_UNIQUE';
  return new Error('Failed query: insert into "webhook_deliveries" (...) values (?, ...)', { cause: libsql });
}

describe('isUniqueConstraintError', () => {
  it('recognises the pre-0.45 flat message shape', () => {
    expect(isUniqueConstraintError(flatUnique())).toBe(true);
  });

  it('recognises the 0.45 wrapped cause chain', () => {
    expect(isUniqueConstraintError(wrappedUnique())).toBe(true);
  });

  it('recognises a constraint code even with a generic message', () => {
    const error = new Error('Failed query: insert into "t" values (?)') as Error & { code?: string };
    error.code = 'SQLITE_CONSTRAINT';
    expect(isUniqueConstraintError(error)).toBe(true);
  });

  it('rejects unrelated errors', () => {
    expect(isUniqueConstraintError(new Error('connection refused'))).toBe(false);
    expect(isUniqueConstraintError(new Error('Failed query: insert into "t" values (?)'))).toBe(false);
    expect(isUniqueConstraintError('SQLITE_CONSTRAINT_UNIQUE: UNIQUE constraint failed')).toBe(false);
    expect(isUniqueConstraintError(null)).toBe(false);
    expect(isUniqueConstraintError(undefined)).toBe(false);
  });

  it('stops at a bounded depth and does not loop on cyclic causes', () => {
    const a: Error & { cause?: unknown } = new Error('Failed query: a');
    const b: Error & { cause?: unknown } = new Error('Failed query: b');
    a.cause = b;
    b.cause = a;
    expect(isUniqueConstraintError(a)).toBe(false);
  });
});
