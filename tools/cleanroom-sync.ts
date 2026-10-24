#!/usr/bin/env tsx
/** tools/cleanroom-sync.ts - copies audit artifacts from the clean-room worktree back to the primary root (AUD-CLN-1). */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const argIndex = process.argv.indexOf('--from');
const from = argIndex >= 0 ? path.resolve(process.argv[argIndex + 1] ?? '') : path.join(ROOT, '.cleanroom', 'audit-worktree');
const FILES = ['AUDIT_STATE.json', 'audit-requirements.yml', 'AUDIT_FINDINGS.yml', 'AUDIT_REPORT.md', 'AUDIT_PASSED.flag', 'DONE_CODE.flag'];
const DEPENDENCIES = ['docs/audit', 'evidence/audit'];

function copyFile(relative: string): boolean {
  const source = path.join(from, relative);
  if (!fs.existsSync(source)) return false;
  const target = path.join(ROOT, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  console.log('synced ' + relative);
  return true;
}

function main(): void {
  if (!fs.existsSync(from)) {
    console.log('cleanroom:sync - no clean-room checkout at ' + from + '; nothing to sync');
    return;
  }
  let copied = 0;
  for (const file of FILES) if (copyFile(file)) copied += 1;
  for (const dir of DEPENDENCIES) {
    const source = path.join(from, dir);
    if (!fs.existsSync(source)) continue;
    fs.cpSync(source, path.join(ROOT, dir), { recursive: true, force: true });
    console.log('synced ' + dir);
    copied += 1;
  }
  console.log('cleanroom:sync - ' + copied + ' artifact set(s) synced from ' + from);
}

main();
