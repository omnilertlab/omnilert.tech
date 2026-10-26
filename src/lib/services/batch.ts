/**
 * All-or-nothing batch helper ([PRJ-15]).
 *
 * The services accept a `DbClient` in their context; a transaction exposes the
 * same query surface, so a scoped context only re-types the handle. Keeping the
 * helper out of the action file is what makes the guarantee testable: an
 * integration test can drive two real service writes through it and prove that a
 * failure leaves neither of them applied.
 */
import type { DbClient } from '@/lib/db';
import type { ServiceContext } from '@/lib/services/context';

export async function runAtomically(
  db: DbClient,
  context: ServiceContext,
  run: (scoped: ServiceContext) => Promise<void>,
): Promise<void> {
  await db.transaction(async (tx) => {
    await run({ ...context, db: tx as unknown as ServiceContext['db'] });
  });
}
