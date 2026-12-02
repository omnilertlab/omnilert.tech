/** [ARC-1] [ARC-6] Central configuration & repository invariants */
/**
 * The single `process.env` reader in `src/` ([CFG-1]).
 *
 * All other modules receive `Config` (or a pure resolver taking an `EnvMap`)
 * instead of reading the environment directly. Mode resolution helpers are
 * pure so tests can pass synthetic environments.
 */
import 'server-only';
import path from 'node:path';
import process from 'node:process';
import { z } from 'zod';
import { envFormats } from '@/lib/env-schema';
import { defaultOwnerEmail } from '@/lib/seed/studio-profile';
import type { AiProvider, EnvMap, SubsystemModes } from '@/lib/types';

/** Deterministic development encryption key ([CFG-4]); never valid in production. */
export const DEV_ENCRYPTION_KEY_HEX = '4d'.repeat(32);
export const DEV_SESSION_SECRET = 'atelier-foundry-development-session-secret-value';

const HEX64 = /^[0-9a-fA-F]{64}$/;
const booleanish = z
  .string()
  .trim()
  .transform((value) => value.toLowerCase())
  .pipe(z.enum(['true', 'false']));

/** Zod schema for every environment variable the app accepts ([CFG-5]). */
export const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FORCE_MOCK: booleanish.default('false'),
  SHOW_DEMO_CONTENT: booleanish.default('false'),
  APP_BASE_URL: z.string().url().optional(),
  DATA_DIR: z.string().min(1).default('.data'),
  TURSO_DATABASE_URL: z.string().min(1).optional(),
  TURSO_AUTH_TOKEN: z.string().min(1).optional(),
  KV_DRIVER: z.enum(['auto', 'memory', 'file', 'upstash']).default('auto'),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  R2_ENDPOINT: z.string().url().optional(),
  R2_BUCKET: z.string().min(1).optional(),
  R2_ACCESS_KEY_ID: z.string().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  R2_PUBLIC_BASE_URL: z.string().url().optional(),
  AI_PROVIDER: z.enum(['groq', 'openai', 'anthropic']).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).default('gpt-4o-mini'),
  AI_DAILY_BUDGET_USD: z.coerce.number().positive().default(2),
  AI_MONTHLY_BUDGET_USD: z.coerce.number().positive().default(30),
  GITHUB_TOKEN: z.string().min(1).optional(),
  GITHUB_OWNER: z.string().min(1).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().email().optional(),
  MASTER_ENCRYPTION_KEY: z.string().regex(HEX64, 'expected 64 hexadecimal characters').optional(),
  SESSION_SECRET: z.string().min(32).optional(),
  ALLOW_DEV_KEYS_IN_BUILD: booleanish.default('false'),
  ADMIN_EMAIL: z.string().email().default(defaultOwnerEmail()),
  DEV_LOGIN_ENABLED: booleanish.default('false'),
  /** Opt-in for /api/auth/dev-login outside production (never honoured in production). */
  // No default: an unset flag must stay distinguishable from an explicit 'false',
  // because outside production the quick-login is open by default (AD-40).
  ALLOW_DEV_AUTO_LOGIN: booleanish.optional(),
  WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS: z.coerce.number().int().positive().default(300),
  /** GitHub HMAC secret; unset makes /api/webhooks/github answer 503 ([WHK-1]). */
  GIT_COMMIT: z.string().max(64).optional(),
  BUILD_TIME: z.string().max(64).optional(),
  GITHUB_WEBHOOK_SECRET: z.string().min(16).optional(),
  /** Deploy hook HMAC secret; unset makes /api/webhooks/deploy answer 503 ([WHK-2]). */
  DEPLOY_WEBHOOK_SECRET: z.string().min(16).optional(),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
});

export type RawConfig = z.infer<typeof ConfigSchema>;
export type ConfigKey = keyof RawConfig;

/** Human readable format hint per variable, used by error messages ([CFG-2]). */
export const ENV_FORMATS: Record<ConfigKey, string> = envFormats() as Record<ConfigKey, string>;
/** Thrown when an explicitly provided variable is malformed ([CFG-2]). */
export class ConfigValidationError extends Error {
  readonly variable: string | null;
  readonly issues: readonly string[];

  constructor(variable: string | null, issues: readonly string[]) {
    const header = variable
      ? 'Invalid configuration: ' + variable + ': ' + issues.join('; ')
      : 'Invalid configuration: ' + issues.join('; ');
    super(header);
    this.name = 'ConfigValidationError';
    this.variable = variable;
    this.issues = issues;
  }
}

/** Zod error -> aggregated, variable-named messages. */
export function formatZodIssues(error: z.ZodError): { variable: string | null; issues: string[] } {
  const issues = error.issues.map((issue) => {
    const key = String(issue.path[0] ?? '(root)');
    const hint = key in ENV_FORMATS ? ' (expected ' + ENV_FORMATS[key as ConfigKey] + ')' : '';
    return key + ' ' + issue.message + hint;
  });
  const first = error.issues[0];
  return { variable: first && first.path.length > 0 ? String(first.path[0]) : null, issues };
}

/** Validate any env map into a typed config; throws ConfigValidationError. */
export function parseConfig(env: EnvMap): RawConfig {
  const provided: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string' && value.trim() !== '') provided[key] = value.trim();
  }
  const parsed = ConfigSchema.safeParse(provided);
  if (!parsed.success) {
    const { variable, issues } = formatZodIssues(parsed.error);
    throw new ConfigValidationError(variable, issues);
  }
  return parsed.data;
}

/** Returns true when both variables are present. */
function both(a: string | undefined, b: string | undefined): boolean {
  return typeof a === 'string' && a.length > 0 && typeof b === 'string' && b.length > 0;
}

/** Pure AI provider inference: groq -> openai -> anthropic ([CFG-3.4]). */
export function inferAiProvider(env: EnvMap): AiProvider | null {
  const explicit = env.AI_PROVIDER;
  if (explicit === 'groq' || explicit === 'openai' || explicit === 'anthropic') return explicit;
  if (env.GROQ_API_KEY) return 'groq';
  if (env.OPENAI_API_KEY) return 'openai';
  if (env.ANTHROPIC_API_KEY) return 'anthropic';
  return null;
}

function aiKeyFor(env: EnvMap, provider: AiProvider | null): string | undefined {
  if (provider === 'groq') return env.GROQ_API_KEY;
  if (provider === 'openai') return env.OPENAI_API_KEY;
  if (provider === 'anthropic') return env.ANTHROPIC_API_KEY;
  return undefined;
}

/**
 * Resolve every subsystem mode independently ([CFG-3]).
 * Pure: never reads `process.env`, so tests can drive it with synthetic maps.
 */
export function resolveModes(env: EnvMap): SubsystemModes {
  const forceMock = env.FORCE_MOCK === 'true';
  const kvDriver = env.KV_DRIVER ?? 'auto';

  const db = !forceMock && both(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN) ? 'turso' : 'local-sqlite';

  let kv: SubsystemModes['kv'];
  if (kvDriver === 'memory' || env.VITEST === 'true') kv = 'memory';
  else if (kvDriver === 'file') kv = 'file';
  else if (kvDriver === 'upstash') kv = both(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN) ? 'upstash' : 'file';
  else if (both(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN)) kv = 'upstash';
  else kv = 'file';

  const blob = both(env.R2_ENDPOINT, env.R2_BUCKET) && both(env.R2_ACCESS_KEY_ID, env.R2_SECRET_ACCESS_KEY) ? 's3' : 'local';

  const provider = inferAiProvider(env);
  const ai = !forceMock && (aiKeyFor(env, provider) ?? '').length > 0 ? 'live' : 'mock';

  const github = !forceMock && typeof env.GITHUB_TOKEN === 'string' && env.GITHUB_TOKEN.length > 0 ? 'live' : 'mock';

  const email = !forceMock && typeof env.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.length > 0 && typeof env.EMAIL_FROM === 'string' && env.EMAIL_FROM.length > 0
    ? 'live'
    : 'local-mailbox';

  return { db, kv, blob, ai, github, email };
}

export interface SecurityConfig {
  readonly masterKeyHex: string;
  readonly sessionSecret: string;
  readonly usingDefaultDevKeys: boolean;
  readonly allowDevKeysInBuild: boolean;
}

/** Resolve encryption/session secrets with deterministic dev fallbacks ([CFG-4]). */
export function resolveSecurity(raw: RawConfig, env: EnvMap): SecurityConfig {
  const isProduction = raw.NODE_ENV === 'production';
  const explicitKey = env.MASTER_ENCRYPTION_KEY;
  const explicitSecret = env.SESSION_SECRET;
  const usingDefaultDevKeys = isProduction
    ? !(explicitKey && explicitSecret)
    : !(explicitKey && explicitSecret);
  return {
    masterKeyHex: explicitKey ?? DEV_ENCRYPTION_KEY_HEX,
    sessionSecret: explicitSecret ?? (isProduction ? DEV_SESSION_SECRET + '-prod' : DEV_SESSION_SECRET),
    usingDefaultDevKeys,
    allowDevKeysInBuild: raw.ALLOW_DEV_KEYS_IN_BUILD === 'true',
  };
}

export interface Config {
  readonly raw: RawConfig;
  readonly modes: SubsystemModes;
  readonly security: SecurityConfig;
  readonly dataDir: string;
  readonly dbUrl: string;
  readonly aiProvider: AiProvider | null;
  readonly isProduction: boolean;
  /** 'ok' | 'degraded' - degraded when live traffic would run on dev keys. */
  readonly health: 'ok' | 'degraded';
  readonly remediation: readonly string[];
}

/** Build a `Config` from an env map (pure). */
export function buildConfig(env: EnvMap): Config {
  const raw = parseConfig(env);
  const modes = resolveModes(env);
  const security = resolveSecurity(raw, env);
  const dataDir = path.isAbsolute(raw.DATA_DIR) ? raw.DATA_DIR : raw.DATA_DIR;
  const dbUrl = modes.db === 'turso' ? (raw.TURSO_DATABASE_URL ?? '') : 'file:' + path.posix.join(dataDir.replace(/\\/g, '/'), 'foundry.db');
  const degraded = raw.NODE_ENV === 'production' && security.usingDefaultDevKeys && !security.allowDevKeysInBuild;
  const remediation = degraded
    ? ['Set MASTER_ENCRYPTION_KEY to 64 hex characters (openssl rand -hex 32).', 'Set SESSION_SECRET to at least 32 random characters.', 'Set ALLOW_DEV_KEYS_IN_BUILD=true only for CI builds that do not serve live traffic.']
    : security.allowDevKeysInBuild && security.usingDefaultDevKeys
      ? ['Development keys are explicitly allowed for this build; rotate them before serving live traffic.']
      : [];
  return {
    raw,
    modes,
    security,
    dataDir,
    dbUrl,
    aiProvider: inferAiProvider(env),
    isProduction: raw.NODE_ENV === 'production',
    health: degraded ? 'degraded' : 'ok',
    remediation,
  };
}

/** Validate a raw env map, throwing ConfigValidationError on malformed values ([CFG-2]). */
export function validateStartupConfig(env: EnvMap): Config {
  return buildConfig(env);
}

/** Parse the real process environment once ([CFG-1]). */
export function envFromProcess(): EnvMap {
  return process.env as EnvMap;
}

let cached: Config | null = null;

/** Cached config for the current process. */
export function getConfig(): Config {
  cached ??= validateStartupConfig(envFromProcess());
  return cached;
}

/** Test helper: clear the process-level memo. */
export function resetConfigCache(): void {
  cached = null;
}

/** Every environment variable read by this module (for CFG-5 parity checks). */
export function configKeys(): ConfigKey[] {
  return Object.keys(ConfigSchema.shape) as ConfigKey[];
}