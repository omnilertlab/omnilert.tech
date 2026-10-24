#!/usr/bin/env tsx
/**
 * tools/design-lint.ts - Swiss-grid design system linter (BRIEF.md section 5.2, [DSN-*]).
 *
 * Rules:
 *  no-arbitrary-values  - Tailwind arbitrary values (p-[13px], text-[#fff]) are forbidden.
 *  off-grid-spacing     - inline numeric spacing values must sit on the 4px baseline grid.
 *  raw-hex-color        - raw hex colours outside the seed module are forbidden.
 *  pure-black-white     - bg-white/bg-black/text-white/text-black utilities are forbidden.
 *  viewport-units       - w-screen/h-screen are forbidden (use tokens and dvh).
 *  inline-font-family   - inline fontFamily values and font-[...] are forbidden.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.css']);

export interface Violation {
  file: string;
  line: number;
  rule: string;
  message: string;
  snippet: string;
}

export const RULES = [
  'no-arbitrary-values',
  'off-grid-spacing',
  'raw-hex-color',
  'pure-black-white',
  'viewport-units',
  'inline-font-family',
] as const;

function isSeedPath(relPath: string): boolean {
  const normalised = relPath.replace(/\\/g, '/');
  // Seed data and the sanctioned OG literal tokens are the only places allowed raw colour literals (AD-30).
  return normalised.startsWith('src/lib/seed/') || normalised.startsWith('src/lib/brand/');
}

/** Satori (next/og) accepts inline styles only, so OG image routes are exempt from the token rules (AD-30). */
function isOgImagePath(relPath: string): boolean {
  return relPath.replace(/\\/g, '/').endsWith('/opengraph-image.tsx') || relPath.replace(/\\/g, '/') === 'src/app/opengraph-image.tsx';
}

export function lintContent(relPath: string, content: string): Violation[] {
  const violations: Violation[] = [];
  const seed = isSeedPath(relPath);
  content.split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;
    const snippet = text.trim().slice(0, 160);
    const add = (rule: string, message: string) => violations.push({ file: relPath, line, rule, message, snippet });
    if (/\b[a-z][a-z0-9-]*-\[[^\]\s]+\]/.test(text)) add('no-arbitrary-values', 'Tailwind arbitrary value detected; use a design token');
    const styleMatch = text.match(/style=\{\{([^}]*)\}\}/);
    if (styleMatch && styleMatch[1]) {
      const numeric = styleMatch[1].match(/\b(?:padding|margin|gap|top|right|bottom|left|width|height)[A-Za-z]*\s*:\s*['\"]?(\d+)(px)?/g) ?? [];
      for (const decl of numeric) {
        const value = Number(decl.match(/(\d+)/)?.[1] ?? '0');
        if (value % 4 !== 0) add('off-grid-spacing', 'Inline spacing value ' + value + 'px is off the 4px grid');
      }
    }
    if (!seed && /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/.test(text)) add('raw-hex-color', 'Raw hex colour outside the seed module');
    if (/\b(?:bg|text|border)-(?:white|black)\b/.test(text)) add('pure-black-white', 'Pure black/white utility bypasses palette tokens');
    if (/\b[wh]-screen\b/.test(text)) add('viewport-units', 'w-screen/h-screen breaks the grid container');
    if (!isOgImagePath(relPath) && !seed && (/fontFamily\s*:/.test(text) || /\bfont-\[[^\]]+\]/.test(text))) add('inline-font-family', 'Inline font family bypasses typography tokens');
  });
  return violations;
}

function walk(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(entry.name))) out.push(full);
  }
}

function main(): void {
  const json = process.argv.includes('--json');
  const verbose = process.argv.includes('--verbose');
  const targets = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  const files: string[] = [];
  if (targets.length > 0) {
    for (const target of targets) {
      const full = path.resolve(ROOT, target);
      if (fs.existsSync(full) && fs.statSync(full).isDirectory()) walk(full, files);
      else if (fs.existsSync(full)) files.push(full);
    }
  } else {
    walk(path.join(ROOT, 'src'), files);
  }
  const violations: Violation[] = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    violations.push(...lintContent(rel, fs.readFileSync(file, 'utf8')));
  }
  if (json) {
    console.log(JSON.stringify({ files: files.length, violations }, null, 2));
  } else {
    console.log('design:lint - scanned ' + files.length + ' source file(s)');
    for (const violation of violations) {
      console.log('  ' + violation.file + ':' + violation.line + '  [' + violation.rule + '] ' + violation.message);
      if (verbose) console.log('      ' + violation.snippet);
    }
  }
  if (violations.length > 0) {
    console.error('design:lint FAIL - ' + violations.length + ' violation(s)');
    process.exit(1);
  }
  console.log('design:lint OK');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) main();
