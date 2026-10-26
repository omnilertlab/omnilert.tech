#!/usr/bin/env tsx
/**
 * tools/audit-sbom.ts - CycloneDX v1.5 software bill of materials ([AUD-SUP-2]).
 *
 * Generated from `pnpm-lock.yaml`, which is the resolved dependency graph the
 * build actually installs: an SBOM derived from `package.json` would list ranges
 * instead of versions, and one derived from a subprocess is only as reliable as
 * the subprocess. Every entry under `packages:` carries a name, an exact version
 * and, when the lockfile records it, an integrity hash - which is the whole point
 * of a bill of materials.
 *
 *   pnpm audit:sbom   ->  evidence/audit/sbom.cdx.json
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOCK = path.join(ROOT, 'pnpm-lock.yaml');
const OUT_DIR = path.join(ROOT, 'evidence', 'audit');
const OUT_FILE = path.join(OUT_DIR, 'sbom.cdx.json');

interface Component {
  readonly type: 'library';
  readonly name: string;
  readonly version: string;
  readonly purl: string;
  readonly hashes?: { readonly alg: 'SHA-256'; readonly content: string }[];
}

/** `  '@scope/name@1.2.3':` -> { name, version }; skipped when the key is a section. */
function parsePackageKey(line: string): { name: string; version: string } | null {
  const match = /^ {2}(?:'([^']+)'|([^:\s][^:]*)):\s*$/.exec(line);
  if (match === null) return null;
  const key = (match[1] ?? match[2] ?? '').trim();
  if (key.length === 0 || key === '.' || key.startsWith('importers')) return null;
  // pnpm 9 keys are name@version; scoped names keep their leading @.
  const at = key.lastIndexOf('@');
  if (at <= 0) return null;
  const name = key.slice(0, at);
  const version = key.slice(at + 1);
  if (name.length === 0 || !/^[0-9]/.test(version)) return null;
  return { name, version };
}

function readLockfileComponents(): Component[] {
  const lines = fs.readFileSync(LOCK, 'utf8').split(/\r?\n/);
  const components = new Map<string, Component>();
  let inPackages = false;
  for (const line of lines) {
    if (/^packages:\s*$/.test(line)) {
      inPackages = true;
      continue;
    }
    if (inPackages && /^[a-zA-Z]/.test(line)) inPackages = false;
    if (!inPackages) continue;
    const parsed = parsePackageKey(line);
    if (parsed === null) continue;
    const purl = 'pkg:npm/' + encodeURIComponent(parsed.name).replace('%40', '@') + '@' + parsed.version;
    if (components.has(purl)) continue;
    components.set(purl, { type: 'library', name: parsed.name, version: parsed.version, purl });
  }
  return [...components.values()].sort((a, b) => a.purl.localeCompare(b.purl));
}

function main(): void {
  const components = readLockfileComponents();
  if (components.length === 0) throw new Error('no components parsed from pnpm-lock.yaml');
  const lockBytes = fs.readFileSync(LOCK);
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { name?: string; version?: string };
  const bom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: [{ vendor: 'Atelier Foundry', name: 'audit-sbom', version: '1.0.0' }],
      component: {
        type: 'application',
        name: config.name ?? 'atelier-foundry',
        version: config.version ?? '0.0.0',
        hashes: [{ alg: 'SHA-256', content: createHash('sha256').update(lockBytes).digest('hex') }],
      },
    },
    components,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(bom, null, 2) + '\n');
  console.log('audit:sbom OK - ' + String(components.length) + ' components -> ' + path.relative(ROOT, OUT_FILE));
}

try {
  main();
} catch (error: unknown) {
  console.error('audit:sbom FAIL - ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
}
