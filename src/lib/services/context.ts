/**
 * Shared service context: database handle, injected clock and actor ([CFG-6]).
 *
 * Every service module takes a `ServiceContext` so tests can drive the whole
 * mutation surface against a temp-file LibSQL database with a frozen clock.
 */
import type { Clock } from '@/lib/types';
import type { DbClient, DbExecutor, DbTransaction } from '@/lib/db';

/** Who is performing a mutation; written to `audit_logs` ([DB-5]). */
export interface ServiceActor {
  readonly type: 'user' | 'system' | 'agent' | 'api_token';
  readonly id: string | null;
  readonly label: string;
}

export const SYSTEM_ACTOR: ServiceActor = { type: 'system', id: null, label: 'system' };

export interface ServiceContext {
  /** Drizzle client (or transaction) every service writes through. */
  readonly db: DbClient;
  /** Injected clock ([CFG-6]); deterministic in tests. */
  readonly clock: Clock;
  /** Actor recorded on audit rows. */
  readonly actor: ServiceActor;
  /** Optional cache tag invalidation hook (wired in `src/lib/cache.ts`). */
  readonly invalidate?: (tags: readonly string[]) => Promise<void>;
}

export interface ServiceOptions {
  readonly clock?: Clock;
  readonly actor?: ServiceActor;
  readonly invalidate?: (tags: readonly string[]) => Promise<void>;
}

/** Builds a context from a client plus optional overrides. */
export function createServiceContext(db: DbClient, options: ServiceOptions = {}): ServiceContext {
  const context: ServiceContext = {
    db,
    clock: options.clock ?? (() => new Date()),
    actor: options.actor ?? SYSTEM_ACTOR,
    ...(options.invalidate ? { invalidate: options.invalidate } : {}),
  };
  return context;
}

/** Re-binds a context onto a transaction so nested helpers share the same tx. */
export function withDb(context: ServiceContext, db: DbExecutor): ServiceContext {
  const next: ServiceContext = { ...context, db: db as unknown as DbClient };
  return next;
}

/** Milliseconds for the context clock (drizzle stores integers). */
export function nowMs(context: ServiceContext): number {
  return context.clock().getTime();
}

/** A transaction-like executor that also satisfies the context shape. */
export type TxContext = ServiceContext & { readonly db: DbTransaction };
