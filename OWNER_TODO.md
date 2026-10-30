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

## Before the first production deploy (not optional)
1. Rotate the committed fallback secrets: `MASTER_ENCRYPTION_KEY`, `SESSION_SECRET`,
   `CRON_SECRET`, `GITHUB_WEBHOOK_SECRET`, `DEPLOY_WEBHOOK_SECRET`. Zero-env mode uses
   deterministic development keys, which are public knowledge by definition.
2. Decide the `DATA_DIR` volume and schedule `pnpm db:backup` (cron: daily is fine for this
   write volume). A backup you have never restored is a hope, not a backup — rehearse
   `pnpm db:restore` once on a copy.
3. Add the CI workflow secrets so `.github/workflows/ci.yml` and `audit-full.yml` can run.
4. Enable branch protection on `main`: the fast tier must be green before merge.
5. Run `pnpm keys:rotate` and store the new key only in the deployment environment.

## Email domain security: SPF, DKIM and DMARC ([AUD-SEC-12])

Required before pointing the studio domain at a live mailbox provider. In zero-env mode the
LocalMailboxDriver writes to `.data/mailbox/`, so none of this is needed to run locally.

1. **SPF** - publish one TXT record on the root domain listing only the senders you use:
   `v=spf1 include:<provider-spf-host> -all`. Start with `~all` while you confirm delivery,
   then tighten to `-all`. More than one SPF record breaks the check.
2. **DKIM** - generate a key pair in the provider console, publish the public key as
   `<selector>._domainkey.<domain>`, enable signing, then send a test messsage and confirm
   `dkim=pass` in the received headers.
3. **DMARC** - publish `_dmarc.<domain>` as `v=DMARC1; p=none; rua=mailto:<address>` to
   collect reports first, then move to `p=quarantine` and finally `p=reject`.
4. Keep `RESEND_API_KEY` (or your provider key) in the secret store, never in the repo.
