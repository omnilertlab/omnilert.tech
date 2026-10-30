/**
 * Master key rotation ([P10], [SEC-7]).
 *
 * Re-encrypts every envelope in the database from the current
 * `MASTER_ENCRYPTION_KEY` to a new one, in a single transaction per table, so a
 * failed rotation leaves the database exactly as it was rather than half
 * rotated. Prints the new key only after the commit: a rotation that reports
 * success before the data is safe is worse than no rotation at all.
 *
 * The envelope columns are the user TOTP secrets, the outbound webhook secrets
 * and the waitlist emails - the three tables that actually carry ciphertexts
 * (verified against the schema; users have no email ciphertext column, their
 * emails are plaintext identifiers).
 *
 *   pnpm tsx scripts/rotate-keys.ts --new-key <64 hex chars>
 */
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { waitlistEntries, webhooksOutbound, users } from '@/lib/db/schema';
import { getConfig } from '@/lib/config';
import { isEnvelope, rotateEnvelope } from '@/lib/security/crypto';

const HEX64 = /^[0-9a-fA-F]{64}$/;

function newKeyFromArgs(): string {
  const index = process.argv.indexOf('--new-key');
  const provided = index >= 0 ? process.argv[index + 1] : undefined;
  if (provided === undefined) return randomBytes(32).toString('hex');
  if (!HEX64.test(provided)) {
    console.error('rotate-keys FAIL - --new-key must be 64 hexadecimal characters');
    process.exit(2);
  }
  return provided.toLowerCase();
}

async function main(): Promise<void> {
  const handle = getDb();
  const oldKey = getConfig().security.masterKeyHex;
  const newKey = newKeyFromArgs();
  if (newKey === oldKey) {
    console.error('rotate-keys FAIL - the new key equals the current key');
    process.exit(2);
  }

  let rotated = 0;
  await handle.db.transaction(async (tx) => {
    const userRows = await tx.select().from(users);
    for (const row of userRows) {
      if (row.totpSecretCiphertext === null || !isEnvelope(row.totpSecretCiphertext)) continue;
      await tx
        .update(users)
        .set({ totpSecretCiphertext: rotateEnvelope(row.totpSecretCiphertext, oldKey, newKey) })
        .where(eq(users.id, row.id));
      rotated += 1;
    }
    const endpointRows = await tx.select().from(webhooksOutbound);
    for (const row of endpointRows) {
      if (!isEnvelope(row.secretCiphertext)) continue;
      await tx
        .update(webhooksOutbound)
        .set({ secretCiphertext: rotateEnvelope(row.secretCiphertext, oldKey, newKey) })
        .where(eq(webhooksOutbound.id, row.id));
      rotated += 1;
    }
    const waitlistRows = await tx.select().from(waitlistEntries);
    for (const row of waitlistRows) {
      if (!isEnvelope(row.emailCiphertext)) continue;
      await tx
        .update(waitlistEntries)
        .set({ emailCiphertext: rotateEnvelope(row.emailCiphertext, oldKey, newKey) })
        .where(eq(waitlistEntries.id, row.id));
      rotated += 1;
    }
  });
  handle.close();
  console.log('rotate-keys OK - ' + String(rotated) + ' envelope(s) re-encrypted');
  console.log('rotate-keys NEXT - set MASTER_ENCRYPTION_KEY=' + newKey + ' and restart');
}

void main().catch((error: unknown) => {
  console.error('rotate-keys FAIL - ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
