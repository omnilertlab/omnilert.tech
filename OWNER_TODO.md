# Owner TODO - optional live integrations

Every step below is optional. The platform runs fully in zero-env mode without any of them.

1. Generate application secrets:
   - `openssl rand -hex 32` -> `MASTER_ENCRYPTION_KEY`
   - `openssl rand -hex 32` -> `SESSION_SECRET`
   - `openssl rand -hex 32` -> `CRON_SECRET`
   - `openssl rand -hex 32` -> `GITHUB_WEBHOOK_SECRET`
   - `openssl rand -hex 32` -> `DEPLOY_WEBHOOK_SECRET`
   Put them in `.env.local` (never commit it).
2. Optional Turso database: create a database, set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
   Without them the app uses `.data/foundry.db` (LibSQL file).
3. Optional Upstash KV/rate limiting: set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
4. Optional blob storage: set `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
   Without them media is stored under `.data/blobs/`.
5. Optional AI copilot: set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. Without a key the copilot
   returns deterministic local suggestions.
6. Optional GitHub sync: set `GITHUB_TOKEN` and `GITHUB_OWNER`/`GITHUB_REPO`.
7. Optional transactional email: set `RESEND_API_KEY` and `EMAIL_FROM`. Without it emails are
   written to `.data/mailbox/` for inspection.
8. Optional deployment webhook: set `DEPLOY_WEBHOOK_URL` and point GitHub/CI at
   `/api/webhooks/deploy` with `DEPLOY_WEBHOOK_SECRET`.
9. Run `pnpm verify:live` after adding credentials to smoke-test the live paths.
