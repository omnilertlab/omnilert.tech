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
```
pnpm db:backup          # WAL checkpoint, then .data/backups/foundry-<timestamp>.db
```
- The script refuses a remote `TURSO_DATABASE_URL`: use `turso db dump <db> --output backup.sql`
  there, because a local file copy of a remote database is not a backup.
- Media: copy `.data/blobs/` (or the configured S3 bucket with versioning enabled).
- Configuration: `site_settings` lives in the database; it is backed up with the database.

## Restore
```
pnpm db:restore                       # newest backup in .data/backups
pnpm db:restore .data/backups/foundry-2026-01-31T10-00-00-000Z.db
```
1. Stop the app.
2. `pnpm db:restore [path]`. The database being replaced is kept as
   `foundry-before-restore-<timestamp>.db`, so a restore is itself reversible.
3. Copy blobs back into `.data/blobs/` if they were lost.
4. Run `pnpm db:migrate` and `pnpm db:seed` (both idempotent).
5. Start the app and run `pnpm verify:live` (or the health endpoint).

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

### Master encryption key
```
pnpm keys:rotate                       # new random key, re-encrypts every envelope
pnpm keys:rotate --new-key <64 hex>    # or use a key you generated
```
The re-encryption runs in one transaction per table, so a failure leaves the database
untouched. The new key is printed **after** the commit: put it in
`MASTER_ENCRYPTION_KEY` and restart. Rotating `SESSION_SECRET` logs every session out;
rotating `MASTER_ENCRYPTION_KEY` does not.

## Container deployment
```
docker compose up --build      # http://localhost:3000, data in the foundry-data volume
docker compose down            # keeps the volume
```
The image is multi-stage, runs as a non-root user, and health-checks `/api/health`.
`DATA_DIR=/data` is the only state; the volume is the backup target.

## Agent operations
```
pnpm ai:enrich [--project <id>]        # enrich one project, or every unenriched project
pnpm webhook:simulate:cli --help       # signed sample delivery to a configured endpoint
```

## Flags
- Tier B features are OFF by default and gated by `site_settings.feature_flags`.
- Enabling a Tier B flag requires its prerequisites (documented on `/admin/settings`).
- `FORCE_MOCK=true` forces every integration into mock mode for demos and tests.

## Incident checklist
1. Check `/api/health` and application logs.
2. Run `pnpm hygiene:ps` to confirm no orphan processes are exhausting ports.
3. Roll back using the procedure above if the incident correlates with a deploy.
