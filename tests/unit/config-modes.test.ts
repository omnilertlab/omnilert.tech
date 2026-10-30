import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import fc from 'fast-check';
import {
  ConfigSchema, DEV_ENCRYPTION_KEY_HEX, buildConfig, configKeys, getConfig, inferAiProvider, parseConfig,
  resetConfigCache, resolveModes, validateStartupConfig, ConfigValidationError, ENV_FORMATS,
} from '@/lib/config';

const ROOT = path.resolve(import.meta.dirname, '../..');

afterEach(() => {
  resetConfigCache();
});

describe('CFG-2: validation and safe defaults', () => {
  it('zero-env configuration resolves with deterministic defaults', () => {
    const config = buildConfig({});
    expect(config.raw.NODE_ENV).toBe('development');
    expect(config.raw.DATA_DIR).toBe('.data');
    expect(config.raw.AI_DAILY_BUDGET_USD).toBe(2);
    expect(config.dbUrl).toBe('file:.data/foundry.db');
    expect(config.modes).toEqual({ db: 'local-sqlite', kv: 'file', blob: 'local', ai: 'mock', github: 'mock', email: 'local-mailbox' });
  });

  it('throws ConfigValidationError naming the variable and expected format', () => {
    try {
      validateStartupConfig({ AI_DAILY_BUDGET_USD: 'not-a-number' });
      throw new Error('expected a validation error');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigValidationError);
      const typed = error as ConfigValidationError;
      expect(typed.variable).toBe('AI_DAILY_BUDGET_USD');
      expect(typed.message).toContain('AI_DAILY_BUDGET_USD');
      expect(typed.message).toContain('positive number of US dollars');
    }
  });

  it('rejects a short MASTER_ENCRYPTION_KEY', () => {
    expect(() => validateStartupConfig({ MASTER_ENCRYPTION_KEY: 'too-short' })).toThrow(/MASTER_ENCRYPTION_KEY/);
  });

  it('rejects malformed booleans and urls', () => {
    expect(() => validateStartupConfig({ FORCE_MOCK: 'yes' })).toThrow(ConfigValidationError);
    expect(() => validateStartupConfig({ APP_BASE_URL: 'not-a-url' })).toThrow(ConfigValidationError);
  });

  it('parses coerce-able numeric strings', () => {
    const raw = parseConfig({ AI_DAILY_BUDGET_USD: '3.5', RATE_LIMIT_MAX_REQUESTS: '10' });
    expect(raw.AI_DAILY_BUDGET_USD).toBe(3.5);
    expect(raw.RATE_LIMIT_MAX_REQUESTS).toBe(10);
  });

  it('every documented key has a human readable format hint', () => {
    for (const key of configKeys()) {
      expect(ENV_FORMATS[key]).toBeTypeOf('string');
      expect(ENV_FORMATS[key].length).toBeGreaterThan(0);
    }
    expect(configKeys()).toHaveLength(Object.keys(ConfigSchema.shape).length);
  });
});

describe('CFG-3: independent subsystem mode resolution', () => {
  it('db mode requires both Turso variables and respects FORCE_MOCK', () => {
    expect(resolveModes({ TURSO_DATABASE_URL: 'libsql://x.turso.io' }).db).toBe('local-sqlite');
    expect(resolveModes({ TURSO_AUTH_TOKEN: 't' }).db).toBe('local-sqlite');
    expect(resolveModes({ TURSO_DATABASE_URL: 'libsql://x.turso.io', TURSO_AUTH_TOKEN: 't' }).db).toBe('turso');
    expect(resolveModes({ TURSO_DATABASE_URL: 'libsql://x.turso.io', TURSO_AUTH_TOKEN: 't', FORCE_MOCK: 'true' }).db).toBe('local-sqlite');
  });

  it('kv mode honours KV_DRIVER, VITEST and Upstash credentials', () => {
    expect(resolveModes({}).kv).toBe('file');
    expect(resolveModes({ VITEST: 'true' }).kv).toBe('memory');
    expect(resolveModes({ KV_DRIVER: 'memory' }).kv).toBe('memory');
    expect(resolveModes({ KV_DRIVER: 'file', VITEST: 'true' }).kv).toBe('memory');
    expect(resolveModes({ KV_DRIVER: 'file', UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't' }).kv).toBe('file');
    expect(resolveModes({ UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't' }).kv).toBe('upstash');
    expect(resolveModes({ KV_DRIVER: 'upstash', UPSTASH_REDIS_REST_URL: 'https://x' }).kv).toBe('file');
    expect(resolveModes({ KV_DRIVER: 'memory', UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't' }).kv).toBe('memory');
  });

  it('blob mode requires all four R2 variables', () => {
    expect(resolveModes({}).blob).toBe('local');
    const full = { R2_ENDPOINT: 'https://r2.example.com', R2_BUCKET: 'b', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's' };
    expect(resolveModes(full).blob).toBe('s3');
    expect(resolveModes({ ...full, R2_SECRET_ACCESS_KEY: undefined }).blob).toBe('local');
  });

  it('ai mode infers the provider in priority order and respects FORCE_MOCK', () => {
    expect(inferAiProvider({})).toBeNull();
    expect(inferAiProvider({ GROQ_API_KEY: 'g', OPENAI_API_KEY: 'o' })).toBe('groq');
    expect(inferAiProvider({ OPENAI_API_KEY: 'o', ANTHROPIC_API_KEY: 'a' })).toBe('openai');
    expect(inferAiProvider({ ANTHROPIC_API_KEY: 'a' })).toBe('anthropic');
    expect(inferAiProvider({ AI_PROVIDER: 'anthropic', GROQ_API_KEY: 'g' })).toBe('anthropic');
    expect(resolveModes({ OPENAI_API_KEY: 'o' }).ai).toBe('live');
    expect(resolveModes({ OPENAI_API_KEY: 'o', FORCE_MOCK: 'true' }).ai).toBe('mock');
    expect(buildConfig({ OPENAI_API_KEY: 'o' }).aiProvider).toBe('openai');
  });

  it('github and email modes fall back to mocks', () => {
    expect(resolveModes({}).github).toBe('mock');
    expect(resolveModes({ GITHUB_TOKEN: 'ghp_x' }).github).toBe('live');
    expect(resolveModes({ GITHUB_TOKEN: 'ghp_x', FORCE_MOCK: 'true' }).github).toBe('mock');
    expect(resolveModes({}).email).toBe('local-mailbox');
    expect(resolveModes({ RESEND_API_KEY: 'r', EMAIL_FROM: 'a@b.co' }).email).toBe('live');
    expect(resolveModes({ RESEND_API_KEY: 'r' }).email).toBe('local-mailbox');
  });

  it('turso mode builds a libsql url and honours DATA_DIR for local mode', () => {
    const turso = buildConfig({ TURSO_DATABASE_URL: 'libsql://x.turso.io', TURSO_AUTH_TOKEN: 't' });
    expect(turso.modes.db).toBe('turso');
    expect(turso.dbUrl).toBe('libsql://x.turso.io');
    const local = buildConfig({ DATA_DIR: 'custom-data' });
    expect(local.dbUrl).toBe('file:custom-data/foundry.db');
  });

  it('property: modes are always independent and total', () => {
    const optional = fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: undefined });
    const flag = fc.option(fc.constantFrom('true', 'false'), { nil: undefined });
    fc.assert(fc.property(optional, optional, flag, (a, b, force) => {
      const modes = resolveModes({ TURSO_DATABASE_URL: a, TURSO_AUTH_TOKEN: b, FORCE_MOCK: force });
      expect(['turso', 'local-sqlite']).toContain(modes.db);
      expect(['memory', 'file', 'upstash']).toContain(modes.kv);
      expect(['local', 'memory', 's3']).toContain(modes.blob);
      expect(['live', 'mock']).toContain(modes.ai);
    }), { numRuns: 1000 });
  });
});

describe('CFG-4: deterministic dev keys and production guard', () => {
  it('falls back to the documented dev key in development', () => {
    const config = buildConfig({});
    expect(config.security.masterKeyHex).toBe(DEV_ENCRYPTION_KEY_HEX);
    expect(config.security.usingDefaultDevKeys).toBe(true);
    expect(config.health).toBe('ok');
  });

  it('marks production without explicit keys as degraded with remediation', () => {
    const config = buildConfig({ NODE_ENV: 'production' });
    expect(config.health).toBe('degraded');
    expect(config.remediation.length).toBeGreaterThan(0);
    expect(config.isProduction).toBe(true);
  });

  it('production with explicit keys is healthy', () => {
    const config = buildConfig({ NODE_ENV: 'production', MASTER_ENCRYPTION_KEY: 'a'.repeat(64), SESSION_SECRET: 's'.repeat(40) });
    expect(config.health).toBe('ok');
    expect(config.security.usingDefaultDevKeys).toBe(false);
  });

  it('ALLOW_DEV_KEYS_IN_BUILD suppresses the degraded state', () => {
    const config = buildConfig({ NODE_ENV: 'production', ALLOW_DEV_KEYS_IN_BUILD: 'true' });
    expect(config.security.allowDevKeysInBuild).toBe(true);
    expect(config.health).toBe('ok');
    expect(config.remediation.length).toBe(1);
  });
});

describe('CFG-6: injectable clock configuration', () => {
  it('exposes rate limit window configuration', () => {
    const config = buildConfig({ RATE_LIMIT_WINDOW_SECONDS: '30', WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS: '120' });
    expect(config.raw.RATE_LIMIT_WINDOW_SECONDS).toBe(30);
    expect(config.raw.WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS).toBe(120);
  });
});

describe('CFG-1: process.env isolation', () => {
  const offenders = (dir: string): string[] => {
    const found: string[] = [];
    const walk = (current: string): void => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8');
          // Ignore comments: only real code access counts.
          const code = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
          if (/process\.env/.test(code)) found.push(path.relative(ROOT, full).split(path.sep).join('/'));
        }
      }
    };
    walk(dir);
    return found;
  };

  it('src/lib/config.ts is the only src file reading process.env', () => {
    // CFG-1: config.ts is the only config reader; env.ts is the raw snapshot helper.
    // src/middleware.ts is the third, documented exception ([AUD-SEC-2]): the Edge
    // middleware reads NODE_ENV - the build-time-inlined runtime mode, not
    // configuration - because config.ts is 'server-only' and structurally cannot
    // load in the Edge runtime, and the dev-server CSP relaxation depends on the
    // mode. See DECISIONS.md AD-71.
    const offendersFound = offenders(path.join(ROOT, 'src')).filter(
      (file) => file !== 'src/lib/config.ts' && file !== 'src/lib/env.ts' && file !== 'src/middleware.ts',
    );
    expect(offendersFound).toEqual([]);
  });

  it('config.ts guards server-only import', () => {
    const source = fs.readFileSync(path.join(ROOT, 'src/lib/config.ts'), 'utf8');
    expect(source).toMatch(/import 'server-only';/);
  });
});

describe('getConfig memoisation', () => {
  it('returns a cached instance until reset', () => {
    const first = getConfig();
    expect(getConfig()).toBe(first);
    resetConfigCache();
    expect(getConfig()).not.toBe(first);
  });
});
