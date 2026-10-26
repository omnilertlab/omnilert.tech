/**
 * Webhook simulation CLI ([P10], [WH-3]).
 *
 * Delivers a signed sample event to a configured endpoint so an operator can
 * check their receiver without waiting for a real transition. Delegates to
 * `tools/webhook-simulate.ts`, which owns the signing and the delivery log.
 */
import process from 'node:process';
import { spawn } from 'node:child_process';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const child = spawn(process.execPath, ['--import', 'tsx', 'tools/webhook-simulate.ts', ...args], {
    stdio: 'inherit',
    env: { ...process.env },
  });
  child.on('exit', (code) => process.exit(code ?? 1));
}

void main().catch((error: unknown) => {
  console.error('simulate-webhook FAIL - ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
