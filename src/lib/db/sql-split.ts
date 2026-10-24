/**
 * Migration file plumbing shared by the runtime runner and `pnpm db:generate`
 * ([DB-2]).
 *
 * A column-add migration has to be safe on three kinds of database at once: a
 * fresh one where 0000 already created the column, a pre-P4 one that never had
 * it, and an up-to-date one. SQLite has no `ADD COLUMN IF NOT EXISTS`, so files
 * declare `-- directive: idempotent-columns` in their header and are applied
 * statement by statement with only the `duplicate column name` error tolerated.
 */
import type { Client } from '@libsql/client';

/** Header marker for a migration whose column adds may already be applied. */
export const IDEMPOTENT_COLUMNS_DIRECTIVE = '-- directive: idempotent-columns';

/**
 * Splits a migration file into statements.
 *
 * Understands single-quoted literals (including doubled quotes) and line
 * comments, which covers everything a column-add migration contains.
 */
export function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inString = false;
  let inComment = false;
  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];
    const next = sql[index + 1];
    if (inComment) {
      current += char;
      if (char === '\n') inComment = false;
      continue;
    }
    if (inString) {
      current += char;
      if (char === "'") {
        if (next === "'") {
          current += next;
          index += 1;
        } else {
          inString = false;
        }
      }
      continue;
    }
    if (char === '-' && next === '-') {
      inComment = true;
      current += char;
      continue;
    }
    if (char === "'") {
      inString = true;
      current += char;
      continue;
    }
    if (char === ';') {
      statements.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  statements.push(current);
  return statements.map((statement) => statement.trim()).filter((statement) => statement.length > 0);
}

/** True when an ALTER TABLE failed only because the column already exists. */
export function isDuplicateColumnError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /duplicate column name/i.test(message);
}

/**
 * Applies a migration file, tolerating already-applied column adds.
 *
 * Returns the number of statements skipped because their column existed; a
 * failure that is *not* a duplicate column is rethrown, so a real error still
 * stops the run.
 */
export async function applySqlTolerantly(client: Client, sql: string): Promise<number> {
  if (!sql.includes(IDEMPOTENT_COLUMNS_DIRECTIVE)) {
    await client.executeMultiple(sql);
    return 0;
  }
  let skipped = 0;
  for (const statement of splitStatements(sql)) {
    if (/^(?:--.*)$/.test(statement)) continue;
    try {
      await client.executeMultiple(statement + ';');
    } catch (error) {
      if (!isDuplicateColumnError(error)) throw error;
      skipped += 1;
    }
  }
  return skipped;
}
