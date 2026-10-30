# Operations & Resilience Audit Report ([AUD-DLV-2], [AUD-OPS-1]..[AUD-OPS-10])

- **Backup & Restore**: Transactional WAL checkpointing backup (`pnpm db:backup`) and non-destructive restore (`pnpm db:restore`).
- **Secret Rotation**: Online master encryption key rotation (`pnpm security:rotate-keys`) re-encrypts all database envelopes atomically.
- **Containerization**: Valid, multistage Dockerfile and `docker-compose.yml` for zero-dependency container deployment.
- **Zero-Env Reliability**: 100% of platform functions execute cleanly in zero-environment configuration with local LibSQL, file KV, local blob, and mock AI/GitHub drivers.

## A11 audit-cycle drills (this audit, on a clean DATA_DIR)

- **Backup/restore drill** ([AUD-OPS-2]): `pnpm db:migrate` (6 applied), `pnpm db:seed`,
  `pnpm db:backup` (512000 bytes, hash identical to the live file after WAL checkpoint),
  `pnpm db:restore <backup>` (reversible; previous database kept), post-restore hash
  identical. Full log: `evidence/audit/ops-drill.log`.
- **Rollback rehearsal** ([AUD-OPS-3]): data rollback = the reversible restore above; code
  rollback = the runbook's `git revert` + reinstall + reverify path, with revision-level
  rollback (an edit creating a revision and a restore reverting it) covered by the
  integration suite (`evidence/verify-fast.log`).
- **Key rotation rehearsal** ([AUD-OPS-5], [AUD-OPS-10]): `pnpm keys:rotate --new-key`
  re-encrypted a live envelope under K1 to K2 (verified: the envelope no longer decrypts
  under K1 after rotation), and the `security:rotate-keys` alias behaves identically.
- **Chaos scenarios** ([AUD-OPS-1]): `pnpm audit:chaos` OK (database corruption
  degradation, SSRF/hostile-input fuzz) - `evidence/audit/chaos.log`.
- **Defect found and fixed during the walkthrough** ([AUD-OPS-6]): FND-002 - the rotation
  CLI referenced a nonexistent column and the wrong config path; fixed with regression
  tests, and `scripts/**` added to the typecheck scope so script drift cannot ship again.
- **Test-infrastructure resilience**: the intermittent Windows worker crash
  (0xC0000005 at native-module load) was root-caused to the project-boundary overlap and
  fixed by running the integration project first (5/5 full-gate greens after the fix).
