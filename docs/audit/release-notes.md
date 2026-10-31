# Atelier Foundry v1.0.0 Release Notes ([AUD-DLV-2])

## Release Summary
Atelier Foundry v1.0.0 represents the complete, fully audited, production-ready multi-project startup studio platform and agent-native control center.

## Key Features
- **Public Startup Studio**: 7 public projects, 12 engineering guides, changelog feed, roadmap board, interactive stack explorer, and system status page.
- **Admin Control Center**: Executive overview, projects workspace (table and kanban), project/doc/release/roadmap editors, revision rollback, and proposal reviews.
- **Agent Native Surface**: MCP server, markdown content twins, OpenAPI 3.1 specification, and scoped agent API tokens.
- **Security & Privacy First**: Zero non-essential cookies, AES-256-GCM envelope encryption, PBKDF2 password hashing, and full audit logging.
## Release candidate (audit final gate)

- **Audited commit**: 7105cf3 - three consecutive clean-checkout full runs green and
  identical (`evidence/audit/a13-triple-run.log`): `pnpm verify:full` plus all 25 audit
  scripts, 28/28 steps exit 0 in each run.
- **Test totals**: 677 (unit + integration); browser suites 202 public + 48 admin, zero
  failures; coverage gate 8/8 modules at >= 90 percent branch and line coverage.
- **Audit result**: 198/198 AUD IDs PASS or BLOCKED_OWNER (4 BLOCKED_OWNER are the live
  cloud items of [AUD-LIV], owner credentials required); findings FND-001..FND-004 all
  VERIFIED with fix commits and regression tests.
- **Build hash manifest**: commit 7105cf3; tag `release-candidate`; production build from
  `pnpm build` (Next.js 15, React 19), SBOM at `evidence/audit/sbom.cdx.json`.

### Owner summary (plain English)

The platform was independently re-tested end to end: security (strict nonce CSP, HSTS,
injection and secrets scans), UI/UX across seven viewports, accessibility (WCAG 2.2 AA),
performance and load, SEO, content accuracy, compliance, and operations resilience
(backup/restore and key-rotation drills). Four defects were found during the audit and
fixed with regression tests: outdated dependency advisories (zod 4, drizzle 0.45, vitest 5),
a broken exactly-once webhook guard after the drizzle upgrade, a missing rotation-CLI
envelope column, and a dead footer link. Residual risks: two e2e specs are flaky on first
attempt and recover via the configured retry (named in `evidence/audit/a13-triple-run.log`),
and the vitest fork worker on Windows/Node 24 crashes about once in three runs at startup -
mitigated by a logged, signature-gated retry in `tools/verify-fast.ts` (FND-004), upstream
to vitest. Live cloud items (Turso, R2, Resend, GitHub, LLM) are BLOCKED_OWNER until keys
are provisioned: follow `OWNER_TODO.md`, then run `pnpm verify:live`. First production
release: deploy per `RUNBOOK.md` (docker compose or Vercel), then submit sitemaps per
`OWNER_TODO.md` section 4.
