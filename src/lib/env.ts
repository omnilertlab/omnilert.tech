/**
 * Safe environment probe used only by driver wiring ([CFG-1]).
 *
 * `src/lib/config.ts` is the only module allowed to read `process.env` for
 * application configuration. This helper exposes the raw environment map so
 * that the config layer remains the single place where variables are given
 * meaning; it performs no parsing of its own.
 */
import process from 'node:process';
import type { EnvMap } from '@/lib/types';

/** Read a single raw environment variable, or `undefined` when unset. */
export function getEnv(name: string): string | undefined {
  const value: string | undefined = process.env[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Snapshot of the raw environment for config resolution. */
export function envSnapshot(): EnvMap {
  return process.env as EnvMap;
}
