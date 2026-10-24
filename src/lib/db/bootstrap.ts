import 'server-only';
import { getDb, type DbHandle } from '@/lib/db';
import { ensureDatabaseReady } from '@/lib/db/migrate';

/**
 * First-request bootstrap ([DB-2]).
 *
 * Pages call `ensureDatabaseReady()` while rendering, but a route handler can be
 * the very first request a fresh clone receives - a login POST, a webhook, an
 * agent API call. On a brand new `.data/` folder the database file exists (LibSQL
 * creates it on open) while the tables do not, so such a request used to fail with
 * "no such table: users".
 *
 * Every route handler that touches the database awaits this first. The work is
 * idempotent and memoised per database handle, so after the first call it is a
 * resolved promise and costs nothing: no extra query per request.
 */
const bootstrapped = new WeakMap<DbHandle, Promise<void>>();

/** Applies pending migrations (and seeds an empty portfolio) exactly once per handle. */
export function ensureBootstrap(): Promise<void> {
  const handle = getDb();
  const existing = bootstrapped.get(handle);
  if (existing) return existing;
  const run = ensureDatabaseReady({ handle })
    .then(() => undefined)
    .catch((error: unknown) => {
      // A failed bootstrap must not be cached, or the next request would inherit
      // the failure instead of retrying once the cause is fixed.
      bootstrapped.delete(handle);
      throw error;
    });
  bootstrapped.set(handle, run);
  return run;
}

/** Clears the memoised bootstrap; used when a test re-points the runtime. */
export function resetBootstrap(): void {
  bootstrapped.delete(getDb());
}
