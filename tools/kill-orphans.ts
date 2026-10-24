#!/usr/bin/env tsx
/**
 * tools/kill-orphans.ts - Windows process hygiene (HARNESS.md H8, brief section 0.6).
 *
 * SAFETY: this tool must never terminate the agent harness or unrelated software.
 * It is dry-run by default; killing requires --force. Candidates must:
 *   - be node.exe processes whose command line references this repository, or
 *   - be next/playwright/vitest processes started from this repository, or
 *   - own a listener on one of the project's dev/test ports.
 * The current process and its ancestor chain are always excluded.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..').toLowerCase();
const FORCE = process.argv.includes('--force');
const PORTS = [3000, 3100, 3101, 3200];

interface ProcessInfo { ProcessId: number; ParentProcessId: number; CommandLine?: string; }

function runPowerShell(script: string): string {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', timeout: 20000 });
}

function listNodeProcesses(): ProcessInfo[] {
  try {
    const output = runPowerShell("Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress");
    const parsed = JSON.parse(output || '[]') as ProcessInfo | ProcessInfo[];
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch { return []; }
}

function portOwners(): number[] {
  try {
    const output = runPowerShell('Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { ' + PORTS.map((port) => '$_.LocalPort -eq ' + port).join(' -or ') + ' } | Select-Object -ExpandProperty OwningProcess | ConvertTo-Json -Compress');
    const parsed = JSON.parse(output || '[]') as number | number[];
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch { return []; }
}

function ancestorSet(processes: ProcessInfo[]): Set<number> {
  const byId = new Map<number, ProcessInfo>();
  for (const proc of processes) byId.set(proc.ProcessId, proc);
  const ancestors = new Set<number>();
  let current = process.pid;
  for (let depth = 0; depth < 10; depth += 1) {
    ancestors.add(current);
    const found = byId.get(current);
    if (!found) break;
    current = found.ParentProcessId;
  }
  return ancestors;
}

function suspicious(proc: ProcessInfo): boolean {
  const command = (proc.CommandLine ?? '').toLowerCase();
  if (command.includes('deepseek harness') || command.includes('app.asar')) return false;
  // Never target the verification tooling that is currently orchestrating this check.
  if (/tools[\\/](verify-|kill-orphans)/.test(command.replace(/\\/g, '/'))) return false;
  const normalized = command.replace(/\\/g, '/');
  if (normalized.includes(ROOT.replace(/\\/g, '/'))) return true;
  return /(next dev|next start|playwright|vitest)/.test(normalized) && normalized.includes('omnilertlab');
}

function main(): void {
  const processes = listNodeProcesses();
  const ancestors = ancestorSet(processes);
  const owners = new Set(portOwners());
  const candidates = processes.filter((proc) => !ancestors.has(proc.ProcessId) && (suspicious(proc) || owners.has(proc.ProcessId)));
  if (candidates.length === 0) {
    console.log('hygiene:ps OK - no project-owned orphan processes');
    return;
  }
  console.log('hygiene:ps found ' + candidates.length + ' project process(es):');
  for (const proc of candidates) {
    const command = (proc.CommandLine ?? '').slice(0, 120);
    console.log('  pid=' + proc.ProcessId + ' ' + command);
  }
  if (!FORCE) {
    console.log('hygiene:ps dry-run - pass --force to terminate these processes');
    return;
  }
  for (const proc of candidates) {
    try {
      execFileSync('taskkill', ['/PID', String(proc.ProcessId), '/T', '/F'], { stdio: 'ignore', timeout: 15000 });
      console.log('  killed pid=' + proc.ProcessId);
    } catch {
      console.log('  could not kill pid=' + proc.ProcessId + ' (already exited?)');
    }
  }
  console.log('hygiene:ps OK');
}

main();
