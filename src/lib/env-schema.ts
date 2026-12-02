/**
 * Declarative environment contract ([CFG-5]).
 *
 * Pure metadata module: imported by `src/lib/config.ts` (for validation and
 * error hints) and by verification tooling (for `.env.example` parity). It has
 * no runtime dependencies so tools can load it without the server-only guard.
 */

export interface EnvSpec {
  /** Expected format, shown in ConfigValidationError messages. */
  readonly format: string;
  /** Value used when the variable is unset (zero-environment first launch). */
  readonly zeroEnvDefault: string;
  /** What turns the related subsystem live. */
  readonly liveTrigger: string;
}

export const ENV_SPECS = {
  NODE_ENV: { format: 'one of development|test|production', zeroEnvDefault: 'development', liveTrigger: 'set to production on deployed environments' },
  FORCE_MOCK: { format: 'true or false', zeroEnvDefault: 'false', liveTrigger: 'set to true to force every subsystem into mock mode' },
  SHOW_DEMO_CONTENT: { format: 'true or false', zeroEnvDefault: 'false', liveTrigger: 'set to true only for tests or deliberate demo display' },
  APP_BASE_URL: { format: 'absolute http(s) URL', zeroEnvDefault: '(resolved from site settings in production; localhost in development)', liveTrigger: 'set to override the deployed public origin' },
  DATA_DIR: { format: 'relative directory path', zeroEnvDefault: '.data', liveTrigger: 'points database, KV and media at a persistent volume' },
  TURSO_DATABASE_URL: { format: 'libsql://<database>.turso.io', zeroEnvDefault: '(unset)', liveTrigger: 'set together with TURSO_AUTH_TOKEN for cloud LibSQL' },
  TURSO_AUTH_TOKEN: { format: 'Turso database auth token', zeroEnvDefault: '(unset)', liveTrigger: 'set together with TURSO_DATABASE_URL' },
  KV_DRIVER: { format: 'one of auto|memory|file|upstash', zeroEnvDefault: 'auto', liveTrigger: 'set to upstash (with credentials) for shared KV' },
  UPSTASH_REDIS_REST_URL: { format: 'absolute https URL', zeroEnvDefault: '(unset)', liveTrigger: 'set together with UPSTASH_REDIS_REST_TOKEN' },
  UPSTASH_REDIS_REST_TOKEN: { format: 'Upstash REST token', zeroEnvDefault: '(unset)', liveTrigger: 'set together with UPSTASH_REDIS_REST_URL' },
  R2_ENDPOINT: { format: 'absolute https URL', zeroEnvDefault: '(unset)', liveTrigger: 'set with R2_BUCKET + keys for S3/R2 media' },
  R2_BUCKET: { format: 'bucket name', zeroEnvDefault: '(unset)', liveTrigger: 'set with the other R2 variables' },
  R2_ACCESS_KEY_ID: { format: 'access key id', zeroEnvDefault: '(unset)', liveTrigger: 'set with the other R2 variables' },
  R2_SECRET_ACCESS_KEY: { format: 'secret access key', zeroEnvDefault: '(unset)', liveTrigger: 'set with the other R2 variables' },
  R2_PUBLIC_BASE_URL: { format: 'absolute https URL', zeroEnvDefault: '(unset)', liveTrigger: 'serves public CDN URLs for uploaded media' },
  AI_PROVIDER: { format: 'one of groq|openai|anthropic', zeroEnvDefault: '(inferred)', liveTrigger: 'forces a specific provider' },
  GROQ_API_KEY: { format: 'API key', zeroEnvDefault: '(unset)', liveTrigger: 'set to run the AI copilot through Groq' },
  OPENAI_API_KEY: { format: 'API key', zeroEnvDefault: '(unset)', liveTrigger: 'set to run the AI copilot through OpenAI' },
  ANTHROPIC_API_KEY: { format: 'API key', zeroEnvDefault: '(unset)', liveTrigger: 'set to run the AI copilot through Anthropic' },
  AI_MODEL: { format: 'model identifier', zeroEnvDefault: 'gpt-4o-mini', liveTrigger: 'selects the model used in live AI mode' },
  AI_DAILY_BUDGET_USD: { format: 'positive number of US dollars', zeroEnvDefault: '2', liveTrigger: 'caps daily AI spend in live mode' },
  AI_MONTHLY_BUDGET_USD: { format: 'positive number of US dollars', zeroEnvDefault: '30', liveTrigger: 'caps monthly AI spend in live mode' },
  GITHUB_TOKEN: { format: 'GitHub personal access token', zeroEnvDefault: '(unset)', liveTrigger: 'enables live GitHub synchronisation' },
  GITHUB_OWNER: { format: 'GitHub user or organisation name', zeroEnvDefault: '(unset)', liveTrigger: 'selects the organisation scanned in live mode' },
  RESEND_API_KEY: { format: 'Resend API key', zeroEnvDefault: '(unset)', liveTrigger: 'set with EMAIL_FROM to send real email' },
  EMAIL_FROM: { format: 'email address', zeroEnvDefault: '(unset)', liveTrigger: 'set with RESEND_API_KEY to send real email' },
  MASTER_ENCRYPTION_KEY: { format: '64 hexadecimal characters (32 bytes)', zeroEnvDefault: '(deterministic dev key)', liveTrigger: 'required in production for AES-256-GCM envelopes' },
  SESSION_SECRET: { format: 'at least 32 characters', zeroEnvDefault: '(deterministic dev secret)', liveTrigger: 'required in production for session signing' },
  ALLOW_DEV_KEYS_IN_BUILD: { format: 'true or false', zeroEnvDefault: 'false', liveTrigger: 'allows dev keys in production builds (CI only)' },
  ADMIN_EMAIL: { format: 'email address', zeroEnvDefault: '(derived: owner@ + studio primary domain)', liveTrigger: 'receives owner notifications' },
  DEV_LOGIN_ENABLED: { format: 'true or false', zeroEnvDefault: 'false', liveTrigger: 'enables /api/auth/dev-login outside production' },
  ALLOW_DEV_AUTO_LOGIN: { format: 'true or false', zeroEnvDefault: '(unset: enabled outside production)', liveTrigger: 'set to false to close /api/auth/dev-login outside production (never available inside production)' },
  WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS: { format: 'positive integer (seconds)', zeroEnvDefault: '300', liveTrigger: 'webhook replay window' },
  GIT_COMMIT: { format: 'git commit sha', zeroEnvDefault: '(unset: health reports unknown)', liveTrigger: 'stamped by the deploy build for /api/health' },
  BUILD_TIME: { format: 'ISO-8601 timestamp', zeroEnvDefault: '(unset: health reports unknown)', liveTrigger: 'stamped by the deploy build for /api/health' },
  GITHUB_WEBHOOK_SECRET: { format: 'at least 16 characters', zeroEnvDefault: '(unset: /api/webhooks/github answers 503)', liveTrigger: 'verifies GitHub webhook signatures' },
  DEPLOY_WEBHOOK_SECRET: { format: 'at least 16 characters', zeroEnvDefault: '(unset: /api/webhooks/deploy answers 503)', liveTrigger: 'verifies deploy hook signatures' },
  RATE_LIMIT_WINDOW_SECONDS: { format: 'positive integer (seconds)', zeroEnvDefault: '60', liveTrigger: 'rate limit window for admin/API surfaces' },
  RATE_LIMIT_MAX_REQUESTS: { format: 'positive integer', zeroEnvDefault: '120', liveTrigger: 'requests allowed per window' },
} as const satisfies Record<string, EnvSpec>;

export type EnvKey = keyof typeof ENV_SPECS;

export const ENV_KEYS = Object.keys(ENV_SPECS) as EnvKey[];

/** Format hints keyed by variable name. */
export function envFormats(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ENV_KEYS) out[key] = ENV_SPECS[key].format;
  return out;
}