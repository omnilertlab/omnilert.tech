/**
 * JSON column access + the read-path helpers the content layer imports ([DB-3]).
 *
 * Every `*_json` column is a TEXT column. Writes go through `serializeJsonColumn()`
 * (validate, then stringify) and reads go through `parseJsonColumn()` (parse, then
 * validate, then fall back to the documented default). A corrupted row therefore
 * degrades to the default value instead of throwing inside a page render.
 */
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import { TABLES } from '@/lib/db/schema';
import {
  JSON_COLUMN_SCHEMAS,
  JSON_COLUMN_NAMES,
  type JsonColumnName,
} from '@/lib/schemas/json';

export interface JsonParseResult<T> {
  readonly value: T;
  readonly ok: boolean;
}

/**
 * Parses and validates one JSON column value.
 *
 * @param column registered column name, e.g. `'stack_json'`
 * @param raw the TEXT value read from the database (may be null or corrupt)
 * @returns the parsed value, or the documented fallback when parsing fails
 */
export function parseJsonColumn<T = unknown>(column: JsonColumnName, raw: unknown): T {
  const entry = JSON_COLUMN_SCHEMAS[column];
  const fallback = structuredClone(entry.fallback) as T;
  if (typeof raw !== 'string' || raw.trim().length === 0) return fallback;
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw) as unknown;
  } catch {
    return fallback;
  }
  const result = entry.schema.safeParse(decoded);
  return result.success ? (result.data as T) : fallback;
}

/** Same as `parseJsonColumn()` but reports whether the value was valid. */
export function parseJsonColumnResult<T = unknown>(column: JsonColumnName, raw: unknown): JsonParseResult<T> {
  const entry = JSON_COLUMN_SCHEMAS[column];
  const fallback = structuredClone(entry.fallback) as T;
  if (typeof raw !== 'string' || raw.trim().length === 0) return { value: fallback, ok: false };
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw) as unknown;
  } catch {
    return { value: fallback, ok: false };
  }
  const result = entry.schema.safeParse(decoded);
  return result.success ? { value: result.data as T, ok: true } : { value: fallback, ok: false };
}

/** Validates a value against its column schema and serialises it ([DB-3], write side). */
export function serializeJsonColumn(column: JsonColumnName, value: unknown): string {
  const entry = JSON_COLUMN_SCHEMAS[column];
  const result = entry.schema.safeParse(value);
  if (!result.success) {
    const detail = result.error.issues.map((issue) => issue.path.join('.') + ': ' + issue.message).join('; ');
    throw new TypeError('Invalid payload for ' + column + ' - ' + detail);
  }
  return JSON.stringify(result.data);
}

/** Typed convenience readers for the read layer. */
export function readStack(raw: unknown) {
  return parseJsonColumn<readonly { name: string; version: string; role: string }[]>('stack_json', raw);
}

export function readLanguages(raw: unknown): Record<string, number> {
  return parseJsonColumn<Record<string, number>>('languages_json', raw);
}

export function readWeeklyCommits(raw: unknown): number[] {
  return parseJsonColumn<number[]>('weekly_commits_12w_json', raw);
}

export function readCustomMetrics(raw: unknown) {
  return parseJsonColumn<readonly { key: string; label: string; value: number; unit: string; isPublic: boolean }[]>('custom_metrics_json', raw);
}

export function readFeatureFlags(raw: unknown): Record<string, boolean> {
  return parseJsonColumn<Record<string, boolean>>('feature_flags_json', raw);
}

export function readTags(raw: unknown): string[] {
  return parseJsonColumn<string[]>('tags_json', raw);
}

export function readLinks(raw: unknown) {
  return parseJsonColumn<readonly { label: string; url: string; kind: string }[]>('links_json', raw);
}

export function readPricingTiers(raw: unknown) {
  return parseJsonColumn<readonly { name: string; priceUsd: number | null; cadence: string; features: readonly string[] }[]>('pricing_tiers_json', raw);
}

/**
 * Maps a Drizzle row property (`weeklyCommits12wJson`) to its SQL column
 * (`weekly_commits_12w_json`). Derived from the table definitions, so it can
 * never drift from the schema.
 */
function buildJsonKeyMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const table of TABLES as readonly SQLiteTable[]) {
    for (const [key, value] of Object.entries(table as unknown as Record<string, { name?: unknown }>)) {
      const name = value?.name;
      if (typeof name === 'string' && name.endsWith('_json')) map[key] = name;
    }
  }
  return map;
}

export const JSON_KEY_TO_COLUMN: Readonly<Record<string, string>> = buildJsonKeyMap();

/**
 * Parses every `*_json` column on a row object, leaving other fields untouched.
 * Unknown JSON columns (not yet registered) are passed through unchanged.
 */
export function parseRowJsonColumns<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const [key, value] of Object.entries(row)) {
    const columnName = JSON_KEY_TO_COLUMN[key] ?? (key.endsWith('Json') ? camelToSnake(key) : null);
    if (!columnName || !JSON_COLUMN_NAMES.includes(columnName)) continue;
    out[key] = parseJsonColumn(columnName as JsonColumnName, value);
  }
  return out as T;
}

/** `stackJson` -> `stack_json`. */
export function camelToSnake(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase());
}

/** `stack_json` -> `stackJson`. */
export function snakeToCamel(value: string): string {
  return value.replace(/_([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

/**
 * Schema-parity guard ([DB-3]): every TEXT column ending in `_json` declared in a
 * Drizzle table must be registered in `JSON_COLUMN_SCHEMAS`.
 */
export function findUnregisteredJsonColumns(tables: readonly SQLiteTable[]): string[] {
  const declared = new Set<string>();
  for (const table of tables) {
    for (const column of getTableConfig(table).columns) {
      if (column.name.endsWith('_json')) declared.add(column.name);
    }
  }
  return [...declared].filter((name) => !JSON_COLUMN_NAMES.includes(name)).sort();
}
