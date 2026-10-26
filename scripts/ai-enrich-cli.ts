/**
 * AI enrichment CLI ([P10], [AI-1]).
 *
 * Thin wrapper over `tools/enrich.ts` so operators get one documented entry
 * point: `pnpm tsx scripts/ai-enrich-cli.ts --project <id>` enriches one record,
 * and with no arguments it enriches every project that has never been enriched.
 */
import process from 'node:process';

function projectIdFromArgs(): string | null {
  const index = process.argv.indexOf('--project');
  return index >= 0 ? (process.argv[index + 1] ?? null) : null;
}

async function main(): Promise<void> {
  const projectId = projectIdFromArgs();
  const args = projectId === null ? [] : ['--project', projectId];
  const { spawn } = await import('node:child_process');
  const child = spawn(process.execPath, ['--import', 'tsx', 'tools/enrich.ts', ...args], {
    stdio: 'inherit',
    env: { ...process.env, CI: process.env.CI ?? '1' },
  });
  child.on('exit', (code) => process.exit(code ?? 1));
}

void main().catch((error: unknown) => {
  console.error('ai-enrich FAIL - ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
