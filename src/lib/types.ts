/**
 * Shared domain primitives for the studio platform.
 *
 * These types are intentionally free of runtime dependencies so that both the
 * server (Node) and the browser bundles can import them.
 */

/** Injectable clock ([CFG-6]): every time-dependent service accepts one. */
export type Clock = () => Date;

/** Default clock used when no clock is injected. */
export const systemClock: Clock = () => new Date();

/** Branded identifier: prevents accidentally mixing id spaces. */
export type Brand<T, B extends string> = T & { readonly __brand: B };

export type ProjectId = Brand<string, 'ProjectId'>;
export type RevisionId = Brand<string, 'RevisionId'>;
export type UserId = Brand<string, 'UserId'>;
export type MediaAssetId = Brand<string, 'MediaAssetId'>;

/** Narrow a plain string to a branded id (no runtime validation). */
export function brand<T extends string>(value: string): T {
  return value as T;
}

/** Result type used across service boundaries instead of throwing. */
export type Result<T, E = string> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

/** Pagination envelope for list endpoints. */
export interface Paginated<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
  readonly hasNext: boolean;
  readonly hasPrev: boolean;
}

export function paginate<T>(items: readonly T[], page: number, pageSize: number): Paginated<T> {
  const safePageSize = Math.max(1, Math.trunc(pageSize));
  const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));
  const safePage = Math.min(Math.max(1, Math.trunc(page)), totalPages);
  const start = (safePage - 1) * safePageSize;
  const slice = items.slice(start, start + safePageSize);
  return {
    items: slice,
    page: safePage,
    pageSize: safePageSize,
    total: items.length,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrev: safePage > 1,
  };
}

/** Key/value store contract ([ARC-2]). */
export interface KVOptions {
  /** Time-to-live in seconds. */
  readonly ttlSeconds?: number;
}

export interface KVStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<boolean>;
  keys(prefix?: string): Promise<string[]>;
  incr(key: string, ttlSeconds?: number): Promise<number>;
  /** Seconds remaining, or -1 when the key has no expiry, or -2 when missing. */
  ttl(key: string): Promise<number>;
  /** Best-effort mutual exclusion helper. */
  withLock<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T>;
}

export type KVDriverMode = 'memory' | 'file' | 'upstash';

/** Blob storage contract ([ARC-3]). */
export interface BlobMetadata {
  readonly key: string;
  readonly size: number;
  readonly contentType: string;
  readonly createdAt: string;
  readonly etag: string;
}

export interface BlobStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<BlobMetadata>;
  get(key: string): Promise<{ readonly bytes: Uint8Array; readonly meta: BlobMetadata } | null>;
  del(key: string): Promise<boolean>;
  list(prefix?: string): Promise<BlobMetadata[]>;
  stat(key: string): Promise<BlobMetadata | null>;
  /** Returns a URL usable by the browser; local driver returns a data-free path. */
  getSignedDownloadUrl(key: string, ttlSeconds?: number): Promise<string | null>;
}

export type BlobDriverMode = 'local' | 'memory' | 's3';

/** Subsystem modes ([CFG-3]) - resolved independently of each other. */
export type DbMode = 'turso' | 'local-sqlite';
export type AiMode = 'live' | 'mock';
export type GitHubMode = 'live' | 'mock';
export type EmailMode = 'live' | 'local-mailbox';

export type AiProvider = 'groq' | 'openai' | 'anthropic';

export interface SubsystemModes {
  readonly db: DbMode;
  readonly kv: KVDriverMode;
  readonly blob: BlobDriverMode;
  readonly ai: AiMode;
  readonly github: GitHubMode;
  readonly email: EmailMode;
}

/** Environment map accepted by the pure mode resolvers (never process.env directly). */
export type EnvMap = Readonly<Record<string, string | undefined>>;
