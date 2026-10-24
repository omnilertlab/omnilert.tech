# Runbook

Operational procedures for the Atelier Foundry platform.

## Local development
```
pnpm install --frozen-lockfile
cp .env.example .env.local   # optional; zero-env works without it
pnpm dev                     # http://localhost:3000
```

## Verification
```
pnpm verify:fast       # every phase gate
pnpm verify:browser    # UI phases P7-P9
pnpm verify:full       # P10, P11, A13
pnpm report            # regenerate VERIFICATION_REPORT.md
pnpm hygiene:ps        # list project-owned orphan processes; --force to kill
```

## Backup
- Database: copy `.data/foundry.db` (or `turso db dump <db> --output backup.sql` for live Turso).
- Media: copy `.data/blobs/` (or the configured S3 bucket with versioning enabled).
- Configuration: `site_settings` lives in the database; back it up with the database.

## Restore
1. Stop the app.
2. Restore `foundry.db` into `.data/` and blobs into `.data/blobs/`.
3. Run `pnpm db:migrate` and `pnpm db:seed` (idempotent).
4. Start the app and run `pnpm verify:live` (or the health endpoint).

## Rollback
1. `git revert <commit>` or check out the previous tag.
2. `pnpm install --frozen-lockfile`.
3. If the schema changed, restore the previous database snapshot before starting.
4. Run `pnpm verify:fast` and `pnpm verify:browser` on the restored revision.

## Secret rotation
1. Generate new values with `openssl rand -hex 32`.
2. Update the deployment environment (never the repository).
3. Restart the app; active sessions are invalidated when `SESSION_SECRET` changes.
4. Rotate webhook secrets on both sides simultaneously to avoid dropped deliveries.

## Flags
- Tier B features are OFF by default and gated by `site_settings.feature_flags`.
- Enabling a Tier B flag requires its prerequisites (documented on `/admin/settings`).
- `FORCE_MOCK=true` forces every integration into mock mode for demos and tests.

## Incident checklist
1. Check `/api/health` and application logs.
2. Run `pnpm hygiene:ps` to confirm no orphan processes are exhausting ports.
3. Roll back using the procedure above if the incident correlates with a deploy.
