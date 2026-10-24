/**
 * Reads the route inventory straight off the filesystem.
 *
 * The OpenAPI test needs the list of `route.ts` files that actually exist, mapped
 * to the URL paths they answer, so it can prove the document and the disk agree.
 */
import fs from 'node:fs';
import path from 'node:path';
import { API_ROUTES } from '@/lib/openapi';

/** Walks `src/app/api` and returns every route file, relative to the repo root. */
export function routeFilesUnderApi(apiRoot: string): string[] {
  const repoRoot = path.resolve(apiRoot, '..', '..', '..');
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'route.ts') files.push(path.relative(repoRoot, full).split(path.sep).join('/'));
    }
  };
  walk(apiRoot);
  return files.sort();
}

/** URL paths the registry documents, plus the files it names. */
export function countDocumentedRoutes(): { files: Set<string>; paths: Set<string> } {
  return {
    files: new Set(API_ROUTES.map((spec) => spec.file)),
    paths: new Set(API_ROUTES.map((spec) => spec.path)),
  };
}
