=====================================================================
ATELIER FOUNDRY - MASTER BUILD & AUDIT BRIEF (BRIEF.md)
The Autonomous Multi-Project Startup Control Center, Public Studio Hub & Agent-Native Platform
=====================================================================

SECTION 0. AUTONOMOUS CAPTAIN, AGENT-TEAMS & HARNESS CONTRACT (READ FIRST, OBEY ALWAYS)

0.1 Mission & Continuous Multi-Phase Execution ([CON-1]):
You are operating under the Autonomous Captain & Agent-Teams Execution Harness (max_goal_rounds=100). Your mission is to build the complete multi-project startup studio platform specified in this BRIEF.md from P0 through P11, earn DONE_CODE.flag, and immediately execute the full clean-room post-build audit from A0 through A13 per AUDIT.md until AUDIT_PASSED.flag is verified on disk and committed to git HEAD in the primary repository root.
  a) Continuous Execution Override: When driven by the Multi-Phase Captain prompt, do NOT pause or terminate the goal between phases. Transition immediately from phase to phase across the strict sequential DAG:
     P0 -> P1 -> P2 -> P3 -> P4 -> P5 -> P6 -> P7 -> P8 -> P9 -> P10 -> P11 (DONE_CODE.flag) -> A0 -> A1 -> A2 -> A3 -> A4 -> A5 -> A6 -> A7 -> A8 -> A9 -> A10 -> A11 -> A12 -> A13 (AUDIT_PASSED.flag).
  b) Single-Phase Compatibility: Every phase gate MUST leave the repository in a clean, committed, self-contained state so that both continuous multi-phase runs and single-phase-per-session launchers (PROMPT.md) work identically.
  c) Zero Questions: Never ask the user questions or wait on interactive prompts. Pass non-interactive flags (CI=1, --yes) everywhere. Resolve every ambiguity autonomously using the rules in this brief and log every decision in DECISIONS.md.

0.2 Agent-Team Role Architecture ([CON-2]):
The Captain coordinates three specialized sub-agents across the DAG:
  a) Phase-Builder (Build Sub-Agent): Executes individual build phases (P0 through P11), writing production code, migrations, seeds, UI components, API/MCP routes, and tests per BRIEF.md and HARNESS.md.
  b) CleanRoom-Auditor (Audit Sub-Agent): Executes post-build audit phases (A0 through A13) inside a clean-room git worktree (.cleanroom/audit-worktree) per AUDIT.md, writing independent verification scripts, logging findings in AUDIT_FINDINGS.yml, implementing root-cause fixes + regression tests within the same phase, and verifying AUD IDs.
  c) Gatekeeper-Sync (Verification, Hygiene & Git Sub-Agent): Runs after EVERY single build or audit phase to execute the required verification gate (pnpm verify:fast, pnpm verify:browser, or pnpm verify:full), run pnpm report / pnpm audit:report, enforce Windows process hygiene (pnpm hygiene:ps), synchronize all clean-room files and tracking artifacts back to the primary repository root (pnpm cleanroom:sync), and commit to git HEAD.

0.3 Strict State & Tracking File Contract ([CON-3]):
Obey HARNESS.md H3 and AUDIT.md STT-1 strictly. Create NO unapproved scratch or tracking files in the repository root (an audit check in A0 verifies root file hygiene):
  a) Build Mode Root Files (created in P0, updated at every phase gate):
     - AGENTS.md (and identical rules in .github/copilot-instructions.md per H14)
     - STATE.json: { phase, currentTask, nextActions: [3..5 strings], lastVerifyTier, lastVerifyStatus, lastVerifyTimestamp, commitHash, counts: { pass, fail, todo, blockedOwner }, blockers: string[] }
     - requirements.yml: Every bracketed [ID] in BRIEF.md with fields: id, text, phase, implementing_files, verifier, status (TODO | PASS | FAIL | BLOCKED_OWNER), evidence, last_run.
     - DECISIONS.md: Architectural decisions (AD-01...), conflict resolutions, and known issues under investigation (per H3/H9).
     - OWNER_TODO.md: Numbered, copy-pasteable steps for optional live owner credentials.
     - VERIFICATION_REPORT.md: Generated exclusively via "pnpm report" (never hand-edited).
     - THIRD_PARTY.md: Complete license and attribution ledger for datasets, fonts, and packages (required by AUD-CMP-6).
     - RUNBOOK.md: Operational procedures for backups, restores, rollbacks, secret rotation, and flags.
     - DONE_CODE.flag: Created ONLY at the end of P11 when all Section 10.1 conditions hold.
  b) Audit Mode Root Files (created in A0 after DONE_CODE.flag exists, synced to primary root after every A0..A13 gate):
     - AUDIT_STATE.json: { phase, currentTask, nextActions: [3 strings], openFindingsBySeverity: { S0, S1, S2, S3, S4 }, lastFullRunResult, lastFullRunCommit, blockers: string[] }
     - audit-requirements.yml: Every [AUD-*] ID from AUDIT.md with id, text, phase, verifier, status (TODO | PASS | FAIL | BLOCKED_OWNER), evidence, last_run.
     - AUDIT_FINDINGS.yml: Defect register (FND-001...) per AUD-STT-3.
     - AUDIT_REPORT.md: Generated exclusively via "pnpm audit:report" (never hand-edited).
     - AUDIT_PASSED.flag: Created ONLY at the end of A13 after three consecutive identical green full runs.

0.4 Requirements Registry & Phase-Aware Checking ([CON-4]):
Every bracketed requirement ID in this brief (e.g., [CON-1], [ARC-1], [PRJ-1], [ADM-1], [PUB-1], [DSN-1], [AGT-1], [AI-1], [WHK-1], [API-1], [SEC-1], [PRIV-1], [CMP-1], [OPS-1], [VER-1]) MUST be transcribed into requirements.yml during P0.
  a) "pnpm req:check" (tools/req-check.ts) parses BRIEF.md for every \[[A-Z]+-\d+\] token and verifies:
     1. 100% of BRIEF.md IDs exist in requirements.yml with non-empty text and verifier fields.
     2. Every requirement whose status is PASS has an existing, non-empty evidence file under evidence/ with a valid timestamp and a verifier command/file that exists on disk.
     3. Every requirement belonging to a completed phase (<= current phase in STATE.json) is either PASS or BLOCKED_OWNER.
  b) "pnpm req:check --strict" (invoked automatically inside "pnpm verify:full" and at P11/A0..A13) additionally fails if ANY requirement across the entire brief is still TODO or FAIL.

0.5 Evidence, Output Hygiene & Anti-Cheating ([CON-5]):
  a) Evidence Rule (H5): Never mark an ID PASS without running its verifier in the current session and writing raw output to evidence/*.log (or evidence/audit/*.log).
  b) Output Hygiene (H8): Redirect verbose test, build, crawl, and Lighthouse output to files under evidence/; print only concise summaries (and at most the last 30 lines on failure) to stdout so agent context stays clean.
  c) Anti-Cheating (H6): Never delete, skip (.skip / .todo), weaken, or special-case a test; never mock the module under test; never hard-code expected test outputs; never lower coverage, mutation, Lighthouse, bundle, or contrast thresholds.

0.6 Windows Cross-Platform & Process Hygiene Rules ([CON-6]):
The execution environment runs on Windows (AUD-PRE-7).
  a) Zero Bash-Only Scripts: Every script in package.json and tools/ MUST execute via Node/tsx (`tsx tools/...`) using Node's native `fs`, `path`, and `child_process` modules. Never use `rm -rf`, `cp -r`, `grep`, `awk`, `sed`, `lsof`, or `kill -9` in package.json scripts.
  b) Mandatory Process Cleanup (`pnpm hygiene:ps` -> `tools/kill-orphans.ts`): At the end of every verification command and phase gate, `Gatekeeper-Sync` MUST run `pnpm hygiene:ps` to terminate any orphaned Next.js test servers, Playwright browser instances, or worker child processes listening on test ports (`3000`, `3100`, `3101`) so ports never collide and the CLI never hangs on open handles.
  c) Clean-Room Worktree Synchronization (`pnpm cleanroom:sync` -> `tools/cleanroom-sync.ts`): During Audit Mode (A0..A13), `CleanRoom-Auditor` executes inside `.cleanroom/audit-worktree` (a git worktree or clean clone per AUD-CLN-1). Before ending any audit phase gate, `Gatekeeper-Sync` MUST run `pnpm cleanroom:sync` to copy all updated source files, tests, `docs/audit/*`, `evidence/audit/*`, `AUDIT_STATE.json`, `audit-requirements.yml`, `AUDIT_FINDINGS.yml`, `AUDIT_REPORT.md`, `DECISIONS.md`, and flags back to the primary repository root and commit them to the primary git HEAD.

0.7 Zero-Environment First Launch Contract ([CON-7]):
A fresh clone or clean-room worktree with ZERO `.env` file MUST pass `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm verify:fast`, `pnpm verify:browser`, and `pnpm verify:full`. With no environment variables present:
  - Database (`db`): Automatically uses local LibSQL/SQLite file at `.data/foundry.db` (auto-migrated and idempotently seeded on first connection).
  - KV Store (`kv`): Automatically uses `FileKVDriver` at `.data/kv/` (atomic temp-file + rename writes) or `MemoryKVDriver` under isolated unit tests.
  - Blob Store (`blob`): Automatically uses `LocalFileBlobDriver` at `.data/media/`, served safely via `/api/media/[...key]`.
  - AI Copilot (`ai`): Automatically uses deterministic `MockAIProvider` (producing schema-valid, grounded structured outputs).
  - GitHub Sync (`github`): Automatically uses deterministic `MockGitHubAdapter`.
  - Email (`email`): Automatically uses `LocalMailboxDriver` writing JSON + HTML messages to `.data/mailbox/`, inspectable at `/admin/dev-mailbox`.
  - Admin Auth (`auth`): Supports full password + TOTP MFA + Magic Link login AND exposes a dev-only one-click **"Instant Dev Owner Sign-In"** on `/admin/login` when `NODE_ENV !== 'production'` or `ALLOW_DEV_AUTO_LOGIN === 'true'` (strictly disabled in production builds unless `ALLOW_DEV_AUTO_LOGIN` is explicitly set for local E2E testing, verified by `AUD-SEC-5`).

0.8 Missing Owner Assets Never Block Progress ([CON-8]):
Detect optional live cloud credentials (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `GITHUB_TOKEN`, `RESEND_API_KEY`, `CLOUDFLARE_API_TOKEN`). When absent, mark only the live cloud smoke checks in Phase A12 as `BLOCKED_OWNER`, record exact setup instructions in `OWNER_TODO.md`, and prove 100% of code paths using local drivers and deterministic test doubles.

0.9 Single Source of Truth Rule ([CON-9]):
Every project, division, metric, relationship, documentation page, release, roadmap milestone, and studio branding string displayed on ANY surface (HTML pages, JSON-LD, REST API, MCP tools, Markdown `.md` routes, `/llms.txt`, `/llms-full.txt`, OpenGraph images, CSV/JSON exports, and Admin views) MUST be read from the relational database via `src/lib/data/`. Zero hard-coded project cards or static marketing arrays in UI components.

---

SECTION 1. PRODUCT VISION, WHITE-LABEL FRAMING & FEATURE TIERING

1.1 The "Mother of All Projects" Platform ([BRAND-1]):
We are building a real, database-backed, full-stack startup studio platform and centralized project control center consisting of three unified surfaces:
  1. **The Admin Control Center (`/admin/*`)**: A high-speed, keyboard-first operating system (Linear / Raycast / Vercel quality) where the founder can create, edit, reorder, draft, schedule, publish, unpublish, roll back, archive, clone, and delete every project in the studio's portfolio without touching code.
  2. **The Public Startup Studio Website (`/`, `/projects/*`, `/division/*`, `/ecosystem`, `/roadmap`, `/changelog`, `/docs/*`, `/status`)**: A restrained, architectural Swiss-grid startup site that dynamically renders database entities into division hubs, filterable Bento grids, rich product landing pages, interactive demos, system architecture diagrams, dependency maps, and live release streams.
  3. **The Agent-Native & Automation Surface (`/AGENTS.md`, `/.well-known/agent.json`, `/llms.txt`, `/llms-full.txt`, `*.md` routes, `/api/mcp`, `/api/openapi.json`, `/api/v1/admin/*`, Webhooks)**: A machine-readable platform enabling AI agents and CI/CD pipelines to discover projects, fetch token-budgeted Markdown slices, query MCP tools, deliver signed GitHub/deployment webhooks, and submit scoped mutations or human-reviewed proposals.

1.2 Configurable White-Label Studio Identity ([BRAND-2], [BRAND-3]):
  - [BRAND-2] Default Seeded Framing: Ships with a credible default studio profile—**Atelier Foundry** (`foundry.studio`, tagline: *"An independent software foundry engineering resilient developer infrastructure, applied AI systems, and autonomous web products"*), defined in `src/lib/seed/studio-profile.ts` and stored in the `site_settings` and `divisions` tables.
  - [BRAND-3] Zero-Code Rebrandability: No component, layout, JSON-LD block, OpenAPI spec, MCP tool description, `/llms.txt`, or legal page may hard-code `"Atelier Foundry"`. Every surface interpolates `site_settings` (`studio_name`, `studio_short_name`, `legal_entity_name`, `tagline`, `hero_headline`, `hero_subheadline`, `primary_domain`, `support_email`, `accent_hex`). Mutating `site_settings` via `/admin/settings` or `PATCH /api/v1/admin/settings` rebrands the entire platform immediately.

1.3 Feature Tiering (Tier A vs. Tier B Flags) ([BRAND-4]):
To satisfy `AUD-PRE-3`, `AUD-FUN-12`, and `AUD-CMP-8`:
  - **Tier A (Core Platform — Mandatory & ON by default)**: All project management, divisions, revisions/rollback, drafts/scheduled publishing, docs, releases, roadmaps, relationships, media library, AI copilot (with mock fallback), GitHub sync/webhooks, MCP server, Markdown routes, `/llms.txt`, RBAC/MFA auth, first-party analytics, and GDPR self-service export/deletion. Feature flags: `enableWaitlists: true`, `enablePublicRoadmap: true`, `enablePublicMetrics: true`, `enableAgentMarkdownRoutes: true`, `enablePublicEcosystemGraph: true`.
  - **Tier B (Legal-Gated Optional Monetization — Default OFF)**: `enablePaidCheckout: false` and `enableExternalAds: false` in `site_settings.feature_flags_json`. Attempting to set either Tier B flag to `true` via the Admin UI or API MUST fail closed with `400 LEGAL_PREREQUISITE_MISSING` unless `docs/legal-review-signed.json` exists with `{ approvedBySolicitor: true, merchantOfRecordConfigured: true }` (verified by test in `AUD-CMP-8`).

---

SECTION 2. FULL-STACK ARCHITECTURE, STACK PINNINGS & CONFIG MATRIX

2.1 Technology Stack ([ARC-1]):
Pin exact versions in `package.json` and enforce Node.js $\ge 20.11.0$:
  - **Framework**: `next@15.5.x` (App Router, Server Components, Server Actions, Route Handlers, single-arg `revalidateTag(tag)`).
  - **Runtime**: `react@19.0.0`, `react-dom@19.0.0`.
  - **Language**: `typescript@^5.7.3` with strict compiler flags (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noImplicitOverride: true`).
  - **Database & ORM**: `@libsql/client@^0.14.0` (local SQLite file `.data/foundry.db` in zero-env mode; Turso cloud LibSQL in live mode) + `drizzle-orm@^0.39.0` + `drizzle-kit@^0.30.0`.
  - **Validation**: `zod@^3.24.2` (single source of truth for env config, API inputs/outputs, MCP schemas, DB JSON columns, and AI structured outputs).
  - **Styling**: `tailwindcss@^3.4.17`, `tailwindcss-animate@^1.0.7`, `postcss@^8.5.2`, `autoprefixer@^10.4.20`, `class-variance-authority@^0.7.1`, `clsx@^2.1.1`, `tailwind-merge@^2.6.0`.
  - **UI & Ergonomics**: `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-popover`, `@radix-ui/react-tabs`, `@radix-ui/react-tooltip`, `@radix-ui/react-select`, `@radix-ui/react-switch`, `@radix-ui/react-checkbox`, `cmdk@^1.0.0`, `sonner@^1.7.0`, `@dnd-kit/core@^6.3.1`, `@dnd-kit/sortable@^10.0.0`, `@dnd-kit/utilities@^3.2.2`.
  - **Motion & Icons**: `framer-motion@^11.18.2` (restricted to `LazyMotion` + `domAnimation` + `m.*`), `lucide-react@^0.475.0`, `geist@^1.3.1`, `next-themes@^0.4.4`.
  - **Content, Search & Sanitization**: `react-markdown@^9.0.3`, `remark-gfm@^4.0.1`, `rehype-slug@^6.0.0`, `rehype-autolink-headings@^7.1.0`, `rehype-sanitize@^6.0.0`, `shiki@^1.29.2`, `htmlparser2@^10.0.0`, `fuse.js@^7.1.0`.
  - **Integrations**: `openai@^4.85.4`, `@anthropic-ai/sdk@^0.39.0`, `@octokit/rest@^21.1.1`, `@octokit/graphql@^8.2.1`, `@octokit/plugin-throttling`, `@octokit/plugin-retry`, `p-limit@^6.2.0`.
  - **Verification & Audit DevDependencies**: `vitest@^3.0.5`, `@vitest/coverage-v8@^3.0.5`, `fast-check@^3.23.2` (property-based testing for `AUD-TQ-9`), `@stryker-mutator/core` + `@stryker-mutator/vitest-runner` (or AST mutation runner in `tools/audit-mutation.ts` for `AUD-TQ-2`), `@playwright/test@^1.50.1`, `@axe-core/playwright@^4.10.1`, `knip@^5.43.0`, `madge@^8.0.0`, `cspell@^8.17.0`, `@cyclonedx/cyclonedx-npm` (or SBOM generator in `tools/audit-sbom.ts`).

2.2 Central Configuration & Mode Matrix ([CFG-1]–[CFG-6]):
  - [CFG-1] Sole `process.env` Reader: `src/lib/config.ts` (guarded by `import "server-only"`) is the ONLY file in `src/` permitted to access `process.env`. `tools/security-scan.ts` and `tests/unit/config-modes.test.ts` fail the build if `process.env` appears anywhere else in `src/`.
  - [CFG-2] Startup Validation & Safe Defaults: `getConfig()` validates all environment variables via Zod with deterministic defaults when variables are unset. If an explicitly provided variable is malformed (e.g., `AI_DAILY_BUDGET_USD="not-a-number"` or `MASTER_ENCRYPTION_KEY="too-short"` when set), `validateStartupConfig()` throws a clear, human-readable `ConfigValidationError` naming the variable and expected format (`AUD-COD-6`).
  - [CFG-3] Independent Subsystem Mode Resolution:
    1. `db.mode`: `'turso'` iff `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set and `FORCE_MOCK !== 'true'`; otherwise `'local-sqlite'` (`file:${DATA_DIR}/foundry.db`).
    2. `kv.mode`: `'upstash'` iff `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set and `KV_DRIVER !== 'file'` and `KV_DRIVER !== 'memory'`; `'memory'` when `KV_DRIVER === 'memory'` or `VITEST === 'true'`; otherwise `'file'` (`.data/kv/`), falling back to `'memory'` if the filesystem is not writable.
    3. `blob.mode`: `'s3'` iff `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` are set; otherwise `'local'` (`.data/media/`).
    4. `ai.mode`: `'live'` iff `FORCE_MOCK !== 'true'` and the selected or inferred provider (`groq` $\rightarrow$ `openai` $\rightarrow$ `anthropic`) has a non-empty API key; otherwise `'mock'`.
    5. `github.mode`: `'live'` iff `FORCE_MOCK !== 'true'` and `GITHUB_TOKEN` is set; otherwise `'mock'`.
    6. `email.mode`: `'live'` iff `FORCE_MOCK !== 'true'`, `RESEND_API_KEY`, and `EMAIL_FROM` are set; otherwise `'local-mailbox'` (`.data/mailbox/`).
  - [CFG-4] Encryption & Session Secrets: In development/test when `MASTER_ENCRYPTION_KEY` (64 hex chars = 32 bytes) or `SESSION_SECRET` (min 32 chars) is unset, `config.ts` uses a deterministic dev key and flags `security.usingDefaultDevKeys = true`. In production mode, if `ALLOW_DEV_KEYS_IN_BUILD !== 'true'` and live traffic hits a mutation without real keys, the health check reports `'degraded'` with remediation instructions.
  - [CFG-5] `.env.example` Parity: Every environment variable read by `src/lib/config.ts` MUST be documented in `.env.example` with its default value, required/optional status, and mode effect. `pnpm manifest:check` verifies 100% 1-to-1 parity between `ConfigSchema` keys in `src/lib/config.ts` and documented keys in `.env.example` (`AUD-CLN-4`).
  - [CFG-6] Deterministic Clocks & Seeds: All time-dependent services (`scheduler`, `rate-limit`, `revisions`, `pulse`, `analytics`, `totp`) accept an optional injected `Clock` (`() => Date`, defaulting to `() => new Date()`) so tests can travel across leap years, month ends, and DST boundaries deterministically (`AUD-PRN-6`, `AUD-DAT-8`).

2.3 Pluggable Storage Drivers ([ARC-2], [ARC-3]):
  - [ARC-2] `KVStore` (`src/lib/kv/{index,memory,file,upstash}.ts`): Implements `get<T>(key)`, `set<T>(key, val, ttlSeconds?)`, `del(key)`, `keys(prefix?)`, `incr(key, ttlSeconds?)`, and `withLock<T>(key, ttlMs, fn)`. `FileKVDriver` uses SHA-256 safe filenames in `.data/kv/`, atomic write-to-temp + `fs.rename`, and an in-process lock map.
  - [ARC-3] `BlobStore` (`src/lib/blob/{index,local,s3,memory}.ts`): Implements `put(key, bytes, contentType)`, `get(key)`, `del(key)`, and `getSignedDownloadUrl(key, ttlSeconds?)`.

2.4 Architectural Boundaries & Repository Layout ([ARC-4]–[ARC-6]):
  - [ARC-4] Strict Layer Isolation:
    - Public and Admin Next.js pages (`src/app/**`) may ONLY read data via `src/lib/data/*` or invoke mutations via `src/lib/services/*` and Server Actions. UI components (`src/components/**`) must NEVER import `src/lib/db/index.ts` directly.
    - Public routes (`src/app/(public)/**`) must NEVER import Admin components (`src/components/admin/**`).
    - Zero circular dependencies across `src/` (enforced by `madge --circular src/` inside `pnpm audit:security` / `AUD-COD-2`).
  - [ARC-5] Deterministic Production Builds: `next.config.ts` sets `productionBrowserSourceMaps: false` (`AUD-CLN-6`), `poweredByHeader: false`, and deterministic chunk/module IDs so consecutive builds from the same commit produce consistent artifacts (`AUD-CLN-3`).
  - [ARC-6] Repository File Structure:
```text
foundry/
├── BRIEF.md                                  # Master Build & Audit Contract (Do NOT edit during audit)
├── HARNESS.md                                # Session & Verification Harness Contract
├── AUDIT.md                                  # Post-Build Clean-Room Audit Specification
├── PROMPT.md                                 # Single-phase launcher compatibility prompt
├── AGENTS.md                                 # Agent discovery map & operating rules
├── STATE.json                                # Build phase state tracker
├── requirements.yml                          # Build requirements registry ([ID] -> verifier -> evidence)
├── DECISIONS.md                              # Architectural decisions, conflict resolutions & known issues
├── OWNER_TODO.md                             # Exact live-credential handoff checklist
├── VERIFICATION_REPORT.md                    # Script-generated build verification report (pnpm report)
├── THIRD_PARTY.md                            # Complete third-party package, font & license inventory
├── RUNBOOK.md                                # Production operations, backup/restore, rollback & chaos guide
├── package.json                              # Pinned dependencies & all verify:*/audit:* scripts
├── tsconfig.json                             # Strict TypeScript configuration
├── next.config.ts                            # Security headers, CSP, image & build settings
├── tailwind.config.ts                        # Semantic design tokens, fonts, Swiss grid
├── drizzle.config.ts                         # Drizzle ORM migration config
├── eslint.config.mjs                         # ESLint 9 flat config + import-boundary rules
├── vitest.config.ts                          # Vitest unit, property, & integration test config
├── playwright.config.ts                      # Multi-browser (Chromium/Firefox/WebKit) & 6-viewport E2E config
├── Dockerfile                                # Multi-stage production container image
├── docker-compose.yml                        # Self-hosted stack with persistent volumes
├── vercel.json                               # Cron schedules & headers
├── .env.example                              # 100% parity with src/lib/config.ts
├── .github/
│   ├── copilot-instructions.md               # Mirror of AGENTS.md harness rules (H14)
│   └── workflows/
│       ├── ci.yml                            # Push/PR zero-env verify:fast + build + verify:browser
│       └── audit-full.yml                    # Manual workflow running clean-checkout full audit (AUD-DLV-4)
├── drizzle/                                  # Versioned SQL migrations + meta journal
├── tools/                                    # Cross-platform Node/TS verification & audit scripts
│   ├── req-check.ts                          # Validates requirements.yml against BRIEF.md & evidence/
│   ├── manifest-check.ts                     # Checks .env.example parity, lockfile sync, build hashes
│   ├── report.ts                             # Generates VERIFICATION_REPORT.md from requirements.yml
│   ├── design-lint.ts                        # Enforces design tokens, bans WebGL/GSAP/shadows/raw hex
│   ├── content-scan.ts                       # Scans copy/guides for reading ease, banned claims, leaked strings
│   ├── license-audit.ts                      # Verifies dependency licenses & validates THIRD_PARTY.md
│   ├── security-scan.ts                      # Scans git working tree & .next/static for secrets/process.env
│   ├── bundle-check.ts                       # Enforces First-Load JS & CSS size budgets
│   ├── kill-orphans.ts                       # Windows/POSIX port & orphaned test process cleanup
│   ├── cleanroom-sync.ts                     # Syncs clean-room worktree artifacts back to primary root
│   ├── audit-check.ts                        # Validates audit-requirements.yml, traceability.csv & findings
│   ├── audit-report.ts                       # Generates AUDIT_REPORT.md from audit registries
│   ├── audit-mutation.ts                     # Deterministic AST mutation runner on core pure logic (AUD-TQ-2)
│   ├── audit-crawl.ts                        # Full sitemap & route crawler with Appendix A assertions
│   ├── audit-load.ts                         # 50 rps sustained & 200 rps spike load tester (AUD-PRF-4)
│   ├── audit-consistency.ts                  # Cross-surface consistency & independent math verifier (AUD-DAT-1/6)
│   ├── audit-sbom.ts                         # Generates CycloneDX v1.5 JSON SBOM to evidence/audit/sbom/
│   └── audit-chaos.ts                        # Executes Appendix D failure & recovery scenarios (AUD-OPS-1)
├── scripts/
│   ├── db-migrate-seed.ts                    # Runs migrations & idempotent studio/project seed
│   ├── db-backup.ts                          # Exports checksummed studio snapshot JSON/ZIP
│   ├── db-restore.ts                         # Restores snapshot with SHA-256 verification
│   ├── rotate-keys.ts                        # Rotates AES-256-GCM MASTER_ENCRYPTION_KEY across DB
│   ├── ai-enrich-cli.ts                      # CLI runner for AI project enrichment
│   └── simulate-webhook.ts                   # Sends signed GitHub/Deploy webhooks to local server
├── docs/
│   └── audit/                                # Generated & maintained during Audit Mode (A0..A13)
│       ├── feature-inventory.md
│       ├── traceability.csv
│       ├── route-inventory.json
│       ├── input-inventory.md
│       ├── calculation-examples.md
│       ├── visual-qa-log.md
│       ├── heuristics.md
│       ├── a11y-conformance.md
│       ├── perf-report.md
│       ├── threat-model.md
│       ├── security-assessment.md
│       ├── seo-report.md
│       ├── compliance-matrix.md
│       ├── ops-resilience-report.md
│       └── release-notes.md
├── src/
│   ├── app/
│   │   ├── layout.tsx                        # Root layout, self-hosted Geist fonts, ThemeProvider, skip link
│   │   ├── globals.css                       # Semantic HSL tokens (Light/Dark), Swiss grid, reduced-motion
│   │   ├── error.tsx                         # Branded 500 error boundary (zero stack trace leak)
│   │   ├── global-error.tsx                  # Root fallback boundary
│   │   ├── not-found.tsx                     # Helpful 404 with search & command-palette recovery
│   │   ├── robots.ts                         # Dynamic robots.txt
│   │   ├── sitemap.ts                        # Dynamic XML sitemap
│   │   ├── manifest.ts                       # Web app manifest
│   │   ├── opengraph-image.tsx               # Dynamic studio OpenGraph image
│   │   ├── llms.txt/route.ts                 # Compact LLM discovery map
│   │   ├── llms-full.txt/route.ts            # Full Markdown corpus of studio, projects, metrics & docs
│   │   ├── sitemap.md/route.ts               # Semantic Markdown sitemap with token estimates
│   │   ├── AGENTS.md/route.ts                # Dynamic agent instructions route
│   │   ├── mcp/route.ts                      # Alias forwarding to /api/mcp
│   │   ├── .well-known/
│   │   │   ├── agent.json/route.ts           # Machine-readable agent capability manifest
│   │   │   ├── api-catalog/route.ts          # RFC 9727 API catalog
│   │   │   ├── mcp/route.ts                  # MCP discovery metadata
│   │   │   ├── llms.txt/route.ts             # Alias for /llms.txt
│   │   │   └── sitemap.md/route.ts           # Alias for /sitemap.md
│   │   ├── (public)/                         # ── Public Website Route Group ──
│   │   │   ├── layout.tsx                    # SiteHeader, EcosystemSwitcher, CommandPalette, SiteFooter
│   │   │   ├── page.tsx                      # `/` Studio Hub
│   │   │   ├── projects/
│   │   │   │   ├── page.tsx                  # `/projects` Filterable directory & side-by-side comparison matrix
│   │   │   │   └── [slug]/
│   │   │   │       ├── page.tsx              # `/projects/[slug]` Canonical project landing page (or 308 redirect)
│   │   │   │       ├── opengraph-image.tsx   # Per-project dynamic OG image
│   │   │   │       ├── docs/[[...docSlug]]/page.tsx # Per-project multi-page documentation reader
│   │   │   │       └── changelog/page.tsx    # Per-project release history
│   │   │   ├── division/[divisionSlug]/page.tsx # `/division/[divisionSlug]` Division landing page
│   │   │   ├── ecosystem/page.tsx            # `/ecosystem` Interactive dependency graph & matrix
│   │   │   ├── roadmap/page.tsx              # `/roadmap` Cross-project milestone board
│   │   │   ├── changelog/page.tsx            # `/changelog` Studio-wide release stream & live pulse
│   │   │   ├── docs/
│   │   │   │   ├── page.tsx                  # `/docs` Global documentation hub & engineering guides
│   │   │   │   └── api/page.tsx              # `/docs/api` Interactive OpenAPI 3.1 reference
│   │   │   ├── tools/
│   │   │   │   └── stack-explorer/page.tsx   # `/tools/stack-explorer` Interactive portfolio stack & metric calculator
│   │   │   ├── status/page.tsx               # `/status` Live subsystem health, uptime, syncs & webhooks
│   │   │   ├── search/page.tsx               # `/search` Server-rendered no-JS search & filter page
│   │   │   ├── accessibility/page.tsx        # `/accessibility` Honest WCAG 2.2 AA accessibility statement
│   │   │   ├── disclosures/page.tsx          # `/disclosures` Transparency, AI usage & monetization policy
│   │   │   ├── privacy/
│   │   │   │   ├── page.tsx                  # `/privacy` Privacy policy, processors & retention schedule
│   │   │   │   └── my-data/page.tsx          # `/privacy/my-data` Self-service GDPR export & erasure portal
│   │   │   └── terms/page.tsx                # `/terms` Terms of service
│   │   ├── (markdown)/                       # ── Agent Markdown Mirror Routes ──
│   │   │   ├── projects.md/route.ts
│   │   │   ├── projects/[slug].md/route.ts
│   │   │   ├── changelog.md/route.ts
│   │   │   └── roadmap.md/route.ts
│   │   ├── (admin)/                          # ── Admin Control Center Route Group ──
│   │   │   └── admin/
│   │   │       ├── login/page.tsx            # Password + TOTP + Magic Link + Non-Prod Dev Owner Quick-Login
│   │   │       └── (protected)/
│   │   │           ├── layout.tsx            # Admin shell: sidebar, breadcrumbs, ⌘K, ? shortcuts, ModeBadge
│   │   │           ├── page.tsx              # `/admin` Executive Overview & portfolio health
│   │   │           ├── projects/
│   │   │           │   ├── page.tsx          # `/admin/projects` Table / Kanban / Bento-Composer + inline edit + bulk bar
│   │   │           │   ├── new/page.tsx      # `/admin/projects/new` Project creation & repo import wizard
│   │   │           │   └── [id]/
│   │   │           │       ├── page.tsx      # `/admin/projects/[id]` 6-Tab Project Editor + Draft Diff + AI Drawer
│   │   │           │       ├── docs/page.tsx # `/admin/projects/[id]/docs` Hierarchical docs tree editor
│   │   │           │       ├── releases/page.tsx # `/admin/projects/[id]/releases` Release & changelog editor
│   │   │           │       ├── roadmap/page.tsx  # `/admin/projects/[id]/roadmap` Roadmap milestone editor
│   │   │           │       ├── relations/page.tsx # `/admin/projects/[id]/relations` Relationship graph editor
│   │   │           │       └── revisions/page.tsx # `/admin/projects/[id]/revisions` Revision diff & 1-click rollback
│   │   │           ├── divisions/page.tsx    # `/admin/divisions` Division CRUD & ordering
│   │   │           ├── media/page.tsx        # `/admin/media` Media library, SVG sanitizer & focal point editor
│   │   │           ├── proposals/page.tsx    # `/admin/proposals` Human approval queue for Agent/AI mutations
│   │   │           ├── analytics/page.tsx    # `/admin/analytics` First-party Human vs. Agent traffic & conversions
│   │   │           ├── activity/page.tsx     # `/admin/activity` Immutable audit log viewer + JSON/CSV export
│   │   │           ├── webhooks/page.tsx     # `/admin/webhooks` Inbound/outbound webhooks & delivery replay
│   │   │           ├── tokens/page.tsx       # `/admin/tokens` Scoped Agent API tokens (fnd_live_*)
│   │   │           ├── team/page.tsx         # `/admin/team` RBAC users, active sessions & TOTP MFA enrollment
│   │   │           ├── settings/page.tsx     # `/admin/settings` White-label studio branding, nav, flags & backups
│   │   │           └── dev-mailbox/page.tsx  # `/admin/dev-mailbox` Local email inspector
│   │   └── api/
│   │       ├── health/route.ts               # GET system health & component telemetry
│   │       ├── pulse/route.ts                # GET ETag-cached release/commit/deployment event stream
│   │       ├── search-index/route.ts         # GET weighted Fuse.js search corpus
│   │       ├── openapi/route.ts              # GET OpenAPI 3.1 JSON spec
│   │       ├── openapi.json/route.ts         # Canonical alias for OpenAPI 3.1 JSON spec
│   │       ├── mcp/route.ts                  # POST/GET Model Context Protocol (MCP) JSON-RPC 2.0 server
│   │       ├── media/[...key]/route.ts       # GET safe local media with sandbox CSP + nosniff
│   │       ├── waitlist/route.ts             # POST signup, GET/DELETE self-service GDPR data export/erasure
│   │       ├── telemetry/route.ts            # POST privacy-preserving first-party event counter
│   │       ├── auth/                         # login, logout, magic-link, totp, dev-login
│   │       ├── webhooks/
│   │       │   ├── github/route.ts           # POST HMAC-signed, idempotent GitHub webhook receiver
│   │       │   └── deploy/route.ts           # POST HMAC-signed, idempotent deployment webhook receiver
│   │       └── v1/
│   │           └── admin/                    # Scoped Bearer-token + Session Admin REST API
│   │               ├── projects/route.ts
│   │               ├── projects/[idOrSlug]/route.ts
│   │               ├── projects/[idOrSlug]/publish/route.ts
│   │               ├── projects/[idOrSlug]/rollback/route.ts
│   │               ├── projects/[idOrSlug]/export/route.ts
│   │               ├── projects/[idOrSlug]/docs/route.ts
│   │               ├── projects/[idOrSlug]/releases/route.ts
│   │               ├── projects/[idOrSlug]/roadmap/route.ts
│   │               ├── projects/[idOrSlug]/relations/route.ts
│   │               ├── ai/assist/route.ts
│   │               ├── sync/github/route.ts
│   │               ├── proposals/route.ts
│   │               ├── media/route.ts
│   │               ├── settings/route.ts
│   │               ├── tokens/route.ts
│   │               ├── webhooks/route.ts
│   │               └── backup/route.ts
│   ├── components/
│   │   ├── ui/                               # Accessible token-driven primitives
│   │   ├── public/                           # Public layout, Bento, cards, DemoRunner, DependencyMap, StackExplorer
│   │   ├── admin/                            # Admin layout, table, inline cells, Kanban, BentoComposer, editors
│   │   └── shared/                           # SafeSvg, RepoLogo, MarkdownRenderer, RelativeTime, Sparkline, ModeBadge
│   └── lib/
│       ├── config.ts                         # Sole process.env reader & mode resolver
│       ├── types.ts                          # Shared Zod schemas & inferred TypeScript types
│       ├── math.ts                           # Pure portfolio statistics, health scores, percentiles & formatting
│       ├── api.ts                            # Error envelope, Zod input validators, rate-limit & method guards
│       ├── icons.ts                          # Whitelist of 50 Lucide icons
│       ├── openapi.ts                        # Complete OpenAPI 3.1 generator
│       ├── mcp.ts                            # Model Context Protocol JSON-RPC 2.0 tool registry & dispatcher
│       ├── search.ts                         # Weighted Fuse.js index builder & query engine
│       ├── db/                               # index.ts, schema.ts, migrate.ts
│       ├── kv/                               # index.ts, memory.ts, file.ts, upstash.ts
│       ├── blob/                             # index.ts, local.ts, s3.ts, memory.ts
│       ├── data/                             # Cached read-only data access layer (unstable_cache + tags)
│       ├── services/                         # Mutating business logic & transaction orchestrators
│       ├── auth/                             # password.ts, session.ts, totp.ts, tokens.ts, rbac.ts, csrf.ts
│       ├── security/                         # headers.ts, sanitize-svg.ts, sanitize-md.ts, crypto.ts, ssrf.ts, rate-limit.ts, webhook-sig.ts
│       ├── ai/                               # prompts.ts, schemas.ts, copilot.ts, cost-guard.ts, providers/
│       ├── github/                           # client.ts, sync.ts, mock-adapter.ts
│       ├── email/                            # index.ts, local-mailbox.ts, resend.ts
│       ├── brand/                            # fallback-logo.ts (xmur3 + mulberry32 deterministic SVG generator)
│       └── seed/                             # studio-profile.ts, sample-projects.ts, index.ts
└── tests/
    ├── unit/                                 # Pure logic, math, property tests, config, sanitizers, crypto, SSRF, RBAC
    ├── integration/                          # CRUD, drafts/revisions/rollback, visibility/IDOR, API/MCP, webhooks, GDPR
    ├── e2e/                                  # Playwright multi-browser, 6-viewport visual, axe-core WCAG 2.2 AA
    └── fixtures/                             # Negative-control fixtures & hostile input corpora (Appendix B)
```

---

SECTION 3. RELATIONAL DATABASE SCHEMA, MATH & PROJECT-MANAGEMENT CORE

3.1 Relational Schema (`src/lib/db/schema.ts`) ([DB-1]–[DB-6]):
  - [DB-1] All 20 Relational Tables: Implement the exact 20 tables specified in Section 2.4 (`site_settings`, `divisions`, `projects`, `project_slug_redirects`, `project_relationships`, `project_revisions`, `project_roadmap_items`, `project_releases`, `project_docs`, `media_assets`, `waitlist_entries`, `users`, `sessions`, `magic_links`, `api_tokens`, `pending_proposals`, `webhooks_outbound`, `webhook_deliveries`, `ai_runs`, `audit_logs`, and `analytics_rollups`) with Drizzle ORM SQLite definitions and versioned SQL migrations in `drizzle/`.
  - [DB-2] Automatic Migration & Idempotent Seed on First Read: `ensureDatabaseReady()` runs pending migrations and checks if `site_settings` or `projects` is empty; if empty, it executes `seedStudioDatabase()` inside a transaction so zero manual CLI setup is required on first launch.
  - [DB-3] Strict JSON Column Validation: Every `*_json` text column is parsed through its corresponding Zod schema on read and validated before write; corrupted JSON never crashes a page render.
  - [DB-4] Referential Integrity & Cascade Rules: Enabling `PRAGMA foreign_keys = ON;` on every LibSQL/SQLite connection so cascading deletes (`project_revisions`, `project_docs`, `project_releases`, `project_roadmap_items`, `project_relationships`, `project_slug_redirects`) behave deterministically.
  - [DB-5] Transactional Mutations: Every multi-table mutation (e.g., publishing a draft $\rightarrow$ updating `projects` + inserting `project_revisions` + inserting `audit_logs` + recording `project_slug_redirects`) runs inside `db.transaction(...)`.
  - [DB-6] Pure Portfolio Math & Derived Metrics Module (`src/lib/math.ts`):
    To provide a rigorous, pure-logic mathematical core for unit, property-based (`AUD-TQ-9`), mutation (`AUD-TQ-2`), and independent re-derivation (`AUD-DAT-1`) testing, implement all derived project and portfolio calculations in `src/lib/math.ts` with zero I/O dependencies:
    1. **Project Maturity & Health Score (`computeProjectHealthScore(project)`)**: Deterministic integer score $\in [0, 100]$ rounded via `Math.round()` (`roundHalfToEven` for ties) from four weighted components:
       $$\text{Score} = \text{clamp}_{0..100}\left(\text{round}\left(0.35 \cdot U + 0.25 \cdot A + 0.20 \cdot D + 0.20 \cdot R\right)\right)$$
       where:
       - $U$ (Uptime score) $= \text{clamp}_{0..100}((\text{uptime90dPct} - 90) \times 10)$ when `healthStatus === 'operational'`, halved if `'degraded'`, `50` if `'maintenance'`, `0` if $< 90\%$.
       - $A$ (Activity score) $= \min(100, \text{commits30d} \times 4)$.
       - $D$ (Documentation completeness) $= \min(100, \text{publishedDocsCount} \times 25 + (\text{hasArchitectureDiagram} ? 25 : 0))$.
       - $R$ (Release cadence) $= \text{publishedReleasesCount} > 0 ? \min(100, 50 + \text{publishedReleasesCount} \times 15) : 20$.
    2. **Health Grade Banding (`computeHealthGrade(score)`)**:
       - Score $\ge 90 \rightarrow \text{'A'}$ (`'Exemplary'`)
       - $80 \le \text{Score} \le 89 \rightarrow \text{'B'}$ (`'Healthy'`)
       - $65 \le \text{Score} \le 79 \rightarrow \text{'C'}$ (`'Active'`)
       - $50 \le \text{Score} \le 64 \rightarrow \text{'D'}$ (`'Developing'`)
       - $\text{Score} < 50 \rightarrow \text{'F'}$ (`'At Risk'`)
    3. **Portfolio Percentile Rank (`computePercentileRank(values, target)`)**: For any metric across public projects (stars, 30d commits, health score, token count), computes the exact mid-rank percentile $\in [0, 100]$ rounded to 1 decimal place:
       $$P(x) = \text{round}_1\left(\frac{\text{count}(v < x) + 0.5 \cdot \text{count}(v = x)}{N} \times 100\right)$$
       Returns `0` when $N = 0$ or input is `NaN`/`null`; strictly monotonic ($x_1 > x_2 \implies P(x_1) \ge P(x_2)$).
    4. **12-Week Velocity Trend (`computeVelocityDeltaPct(weekly12)`)**: Compares the sum of the most recent 4 weeks ($W_{8..11}$) against the prior 4 weeks ($W_{4..7}$):
       $$\Delta\% = \text{round}_1\left(\frac{\sum_{i=8}^{11} W_i - \sum_{i=4}^{7} W_i}{\max\left(1, \sum_{i=4}^{7} W_i\right)} \times 100\right)$$
    5. **Studio Aggregate Telemetry (`computePortfolioAggregates(projects)`)**: Computes `totalPublicProjects`, `liveProductionCount`, `totalStars`, `totalForks`, `totalCommits30d`, `weeklyCommits12wSum` (element-wise 12-week vector sum), `meanHealthScore` (1 decimal place), `medianHealthScore` (1 decimal place), and normalized language byte/percentage distribution across the portfolio.
    6. **Centralized Formatting (`formatMetricValue`, `formatPlural`, `estimateTokens`)**: Locale-independent formatting (`14,200`, `99.95%`, `1 item` vs `2 items`, token estimation $\lceil \text{chars} / 4 \rceil$).

3.2 Project-Management Core Requirements ([PRJ-1]–[PRJ-18], [REL-1]–[REL-5]):
  - [PRJ-1] Complete Lifecycle CRUD: Create, read, update, reorder, clone, archive, soft-delete (move to Trash), restore from Trash, and permanently purge projects from `/admin` or `/api/v1/admin/projects` without touching code.
  - [PRJ-2] Lifecycle Status & Visibility Enforcement:
    - `status`: `'concept' | 'in_development' | 'alpha' | 'beta' | 'live' | 'maintenance' | 'deprecated' | 'archived'`.
    - `visibility`: `'public' | 'unlisted' | 'password_protected' | 'private'`.
    - Only projects with `visibility === 'public'`, `published_at IS NOT NULL`, and `deleted_at IS NULL` appear in public directories, sitemaps, search indexes, `/llms.txt`, MCP `list_projects`, and portfolio aggregates (`AUD-DAT-2` suppression rule: non-public projects NEVER leak counts or numbers into public aggregates).
    - `unlisted` projects render at `/projects/[slug]` with `X-Robots-Tag: noindex, nofollow` and `<meta name="robots" content="noindex, nofollow">`, and are excluded from all directories and sitemaps.
    - `password_protected` projects render an accessible password prompt at `/projects/[slug]`; submitting the valid password sets a signed `HttpOnly` cookie scoped to that slug.
    - `private`, unpublished (`published_at IS NULL`), or trashed (`deleted_at IS NOT NULL`) projects return `404` to unauthenticated visitors and render with a high-contrast **"Admin Draft/Private Preview"** banner for logged-in admins.
  - [PRJ-3] Non-Destructive Working Drafts (`draft_payload_json`): Saving a draft on an already-published project stores edits in `draft_payload_json` and sets `has_unpublished_changes = true` without modifying live public columns. Clicking **Publish** applies the draft to live columns, increments `current_revision_number`, writes an immutable `project_revisions` snapshot, logs to `audit_logs`, fires outbound webhooks, and revalidates cache tags.
  - [PRJ-4] Scheduled Publishing (`scheduled_publish_at`): Projects with `scheduled_publish_at <= clock.now()` are automatically promoted to published status by `processScheduledPublications()`.
  - [PRJ-5] Automatic `308` Slug Redirects on Rename: Renaming a project's `slug` records `old_slug -> project_id` in `project_slug_redirects`. Requests to `/projects/[oldSlug]` or `/projects/[oldSlug].md` issue an HTTP `308 Permanent Redirect` to `/projects/[newSlug]`. Reserved slugs (`new`, `api`, `admin`, `search`, `docs`, `changelog`, `roadmap`, `status`, `ecosystem`, `tools`) and path-traversal/special characters are rejected by Zod validation.
  - [PRJ-6] Fractional Reordering: Drag-and-drop and keyboard (`Alt+ArrowUp` / `Alt+ArrowDown`) reordering updates `sort_order` via midpoint fractional indexing (`(prev + next) / 2`) with automatic renormalization when gap $< 10^{-6}$.
  - [PRJ-7] Hierarchical Multi-Page Project Documentation (`project_docs`): Nested doc pages per project with parent/child relationships, GFM Markdown, sanitized HTML, Shiki code blocks, extracted `h2`/`h3` TOC headings, version tags, and token estimates.
  - [PRJ-8] Structured Project Releases & Changelog (`project_releases`): Versioned releases with semver/date tags, Markdown body, categorized `added`, `changed`, `fixed`, `security`, and `breaking` arrays, prerelease flag, and compare links.
  - [PRJ-9] Per-Project & Studio-Wide Roadmap (`project_roadmap_items`): Milestones with status (`planned`, `in_progress`, `shipped`, `paused`, `cancelled`), quarter label, priority, public toggle, and optional link to a shipped release.
  - [PRJ-10] Live, Derived & Custom Metrics: Each project exposes GitHub metrics, up to 8 custom KPI tiles (`custom_metrics_json` with `isPublic` suppression flag), and the deterministic `healthScore`, `healthGrade`, `starsPercentile`, and `velocityDeltaPct` computed by `src/lib/math.ts`.
  - [PRJ-11] Interactive Data-Driven `DemoSpec`: Supports `terminal` (command/stdout replay), `api` (endpoint picker + request/response inspector), and `config` (interactive form controls interpolating `{{key}}` placeholders without `eval`).
  - [PRJ-12] Pricing, Conversion CTAs & Encrypted Waitlists: Supports `free_oss`, `freemium`, `tiered_saas`, `enterprise`, `waitlist`, and `internal` models, plus encrypted waitlist capture (`waitlist_entries`).
  - [PRJ-13] Field-Level GitHub Sync Locks (`github_sync_lock_fields_json`): Manual admin edits to copy fields automatically lock those fields against being overwritten by future automated GitHub syncs until explicitly unlocked.
  - [PRJ-14] One-Click Project Cloning: Clone any project's structure, stack, demo template, and pricing tiers into a new draft project.
  - [PRJ-15] Atomic Bulk Actions: Multi-select projects in `/admin/projects` to batch-update status, division, visibility, featured flag, AI enrichment, JSON export, archive, or Trash.
  - [PRJ-16] Seeded 8-Project Portfolio (`src/lib/seed/sample-projects.ts`): Seed the 8 realistic projects (`vaulthouse`, `chronicle-db`, `specter-eval`, `lattice-ui`, `edge-pulse`, `wireframe-mcp`, `aether-queue` [unlisted edge case], and `foundry-blueprint`), plus 1 unpublished draft edge-case project (`quantum-ledger`, `in_development`, `private`) to exercise suppression and visibility boundaries out of the box.
  - [PRJ-17] Per-Project & Portfolio CSV/JSON Data Export (`/api/v1/admin/projects/[idOrSlug]/export` & `/projects?format=csv|json`): Public portfolio summary table can be downloaded as clean CSV or JSON (with CSV formula-injection sanitization per Appendix B5), matching page and API metrics 100% (`AUD-DAT-6`).
  - [PRJ-18] Interactive Portfolio Stack & Metric Explorer Tool (`/tools/stack-explorer`): A dedicated interactive public tool allowing visitors to filter projects by tech stack, calculate combined portfolio metrics, inspect health score breakdowns (`U`, `A`, `D`, `R` weights), and share state via clean URL query parameters (`AUD-DAT-11`, `AUD-FUN-4`, `AUD-FUN-5`).
  - [REL-1]–[REL-5] Inter-Project Relationships:
    - [REL-1] Six semantic directed edge types: `powers`, `depends_on`, `companion_to`, `succeeded_by`, `shared_core`, `spin_off_of`.
    - [REL-2] Rejects self-links, duplicates, and dependency cycles.
    - [REL-3] Bidirectional resolution (`outbound` and inverse `inbound` edges) rendered on every project page.
    - [REL-4] Server-rendered interactive SVG dependency graph + accessible HTML table alternative on `/ecosystem` and `/admin/projects/[id]/relations` (`AUD-A11-7`).
    - [REL-5] Automatic suppression of edges connected to non-public/archived/deleted projects on public views.

---

SECTION 4. MODERN ADMIN CONTROL CENTER UI/UX (`/admin/*`)

4.1 Admin Workspace & Ergonomics ([ADM-1]–[ADM-18]):
  - [ADM-1] High-Density Swiss Admin Shell: Collapsible sidebar (`[` shortcut), breadcrumb bar with quick project switcher, active mode indicator (`SystemModeBadge`), pending proposals counter badge, and theme switcher.
  - [ADM-2] Admin & Public Command Palette (`⌘K` / `Ctrl+K`): Instant fuzzy search across projects, docs, releases, settings, and actions (`Create Project`, `Publish Drafts`, `Run AI Copilot`, `Sync GitHub`, `Export Backup`, `Toggle Theme`).
  - [ADM-3] Keyboard Navigation & Shortcuts Dialog (`?`): Supports `g d` (Overview), `g p` (Projects), `g m` (Media), `g a` (Activity), `g s` (Settings), `c` (New Project), `/` (Focus Search), `⌘S` (Save Draft), `⌘Enter` (Publish), and `?` (Keyboard Shortcuts Modal).
  - [ADM-4] Multi-View Projects Workspace (`/admin/projects`): Synchronized **Table View**, **Kanban Status Board** (accessible `@dnd-kit` drag-and-drop + keyboard movement), and **Visual Bento Grid Composer** (live `1x1` / `2x1` / `1x2` / `2x2` span selector and drag reordering).
  - [ADM-5] Optimistic Inline Cell Editing: Click or press `Enter` on any row cell in the Projects Table to edit Name, Tagline, Division, Status, Visibility, Bento Span, or Featured star inline with instant `useOptimistic` feedback.
  - [ADM-6] Floating Multi-Select Bulk Action Bar: Range-select (`Shift+Click`) or select-all (`⌘A`) projects to batch-change status, division, visibility, featured state, AI enrich, export, archive, or delete.
  - [ADM-7] 6-Tab Project Editor (`/admin/projects/[id]`):
    - Sticky action bar with status/visibility pills, *"Unpublished Draft"* badge, **Preview**, **Review Draft Diff**, **Save Draft (`⌘S`)**, and **Publish / Schedule (`⌘Enter`)**.
    - Tabs: (1) *Overview & Copy*, (2) *Brand, SVG Logo & OG Card*, (3) *Stack, Architecture & Metrics*, (4) *Interactive Demo Builder*, (5) *Pricing, Waitlist & CTAs*, (6) *SEO & JSON-LD*.
  - [ADM-8] Hierarchical Documentation Tree Editor (`/admin/projects/[id]/docs`): Nested page tree with drag reordering, split-pane GFM Markdown editor, live Shiki preview, TOC outline, and token counter.
  - [ADM-9] Release & Changelog Manager (`/admin/projects/[id]/releases`): Structured release editor with `Added`/`Changed`/`Fixed`/`Security`/`Breaking` bullet builders and AI commit categorizer.
  - [ADM-10] Roadmap Milestone Manager (`/admin/projects/[id]/roadmap`): Milestone Kanban/list editor with quarter tags, priority, public toggle, and one-click conversion of a shipped milestone into a release draft.
  - [ADM-11] Human-in-the-Loop Proposals Queue (`/admin/proposals`): Side-by-side diff review (`before` vs. `proposed`) for mutations staged by scoped Agent API tokens, `contributor` users, or batch AI runs, with one-click **Approve** or **Reject**.
  - [ADM-12] Executive Overview (`/admin`): Portfolio KPIs, health score distribution, action-required alerts (drafts, proposals, scheduled publishes, webhook failures), recent audit feed, and AI daily budget gauge.
  - [ADM-13] First-Party Analytics Console (`/admin/analytics`): Cookieless daily rollups showing pageviews, CTA clicks, demo runs, doc reads, and Human vs. AI Agent traffic (`/llms.txt`, `.md` routes, MCP calls).
  - [ADM-14] Immutable Audit Log Explorer (`/admin/activity`): Filterable audit trail with JSON diff inspector modal (`before` vs. `after`), actor metadata, and CSV/JSON export.
  - [ADM-15] White-Label Studio Settings (`/admin/settings`): Edit studio name, tagline, hero copy, manifesto, primary domain, accent colors, navigation links, feature flags (enforcing Tier B legal-gate rules), AI daily budget, and one-click backup export/restore.
  - [ADM-16] Scoped Agent API Token Manager (`/admin/tokens`): Create, scope (`read:projects`, `write:projects`, `publish:projects`, etc.), project-restrict, rate-limit, and revoke `fnd_live_*` Bearer tokens.
  - [ADM-17] Webhook Manager (`/admin/webhooks`): Configure outbound webhooks, inspect inbound/outbound delivery logs, and replay deliveries.
  - [ADM-18] Team, RBAC & TOTP MFA Manager (`/admin/team`) + Local Dev Mailbox (`/admin/dev-mailbox`): Manage users/roles (`owner`, `admin`, `editor`, `contributor`, `viewer`), enroll TOTP MFA with recovery codes, revoke sessions, and inspect local emails in `.data/mailbox/`.

4.2 Revision History & Media Library ([REV-1]–[REV-5], [MED-1]–[MED-6]):
  - [REV-1] Immutable `project_revisions` row created on every create, draft save, publish, AI apply, GitHub sync, and rollback.
  - [REV-2] Side-by-side field and line diff viewer at `/admin/projects/[id]/revisions`.
  - [REV-3] One-click rollback to any revision `#N`, creating revision `#(current + 1)` with `trigger_source: 'rollback'`.
  - [REV-4] Slide-over Draft vs. Live Diff Drawer in the project editor before publishing.
  - [REV-5] Revisions included in studio backup exports and verified on restore.
  - [MED-1] Server-side magic-byte validation for PNG, JPEG, WebP, AVIF, SVG, MP4, WebM ($\le 10\text{ MB}$).
  - [MED-2] Automatic AST allowlist sanitization (`sanitizeSvg()`) on every uploaded or pasted SVG.
  - [MED-3] Required `alt_text`, dimensions, and interactive focal-point coordinates (`focal_x`, `focal_y`).
  - [MED-4] SHA-256 content-hash deduplication.
  - [MED-5] Reference tracking across projects and docs before asset deletion.
  - [MED-6] Hardened `/api/media/[...key]` delivery with `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` and `X-Content-Type-Options: nosniff`.

---

SECTION 5. PUBLIC WEBSITE & SWISS-GRID DESIGN SYSTEM

5.1 Public Routes & Content Requirements ([PUB-1]–[PUB-15]):
  - [PUB-1] Global Public Layout: Skip-to-content link, sticky glass `SiteHeader`, keyboard-accessible `EcosystemSwitcher` (`All` + dynamic divisions from DB with roving `tabIndex`, arrow keys, `aria-current="page"`, and sliding pill), `CommandPalette` (`⌘K` / `/`), and `SiteFooter` with `SystemModeBadge`, attribution, and policy links.
  - [PUB-2] Studio Hub Homepage (`/`): Architectural hero with live `StudioPulse` telemetry (total public projects, live systems, total stars, 30d commits, mean health score, 12-week sparkline), Division Bento cards, filterable `ProjectShowcase` Bento grid, interactive Ecosystem Dependency preview, and Latest Releases + Roadmap band.
  - [PUB-3] Container-Query `ProjectCard`: Adapts to `1x1`, `2x1`, `1x2`, and `2x2` spans; displays sanitized `RepoLogo`, name, status badge (icon + text), division badge, tagline, top-3 stack pills + language bar, stars/KPI, health grade badge (`A`–`F`), latest release tag, 12-week sparkline, relative timestamp, and `Copy .md` button.
  - [PUB-4] Canonical Project Landing Page (`/projects/[slug]`): Sticky scroll-spy sub-nav (`Overview`, `Architecture`, `Demo`, `Docs`, `Roadmap`, `Releases`, `Ecosystem`), KPI & health score breakdown tiles, server-generated SVG architecture diagram + accessible companion table, `DemoRunner`, docs preview, release timeline, bidirectional relationship cards, and pricing/waitlist CTA.
  - [PUB-5] Multi-Page Project Documentation Reader (`/projects/[slug]/docs/[[...docSlug]]`): 3-column reader with nested doc tree sidebar, GFM + Shiki body, scroll-spy TOC, token estimate badge, and *"Copy as Markdown"* / *"Raw `.md`"* actions.
  - [PUB-6] Filterable Directory & Side-by-Side Comparison Matrix (`/projects`): Grid/table toggle, instant filter bar, CSV/JSON export links, and side-by-side comparison drawer for up to 3 projects.
  - [PUB-7] Division Hubs (`/division/[divisionSlug]`): Division manifesto, custom geometric SVG motif, division aggregate stats, and filtered `ProjectShowcase`.
  - [PUB-8] Interactive Ecosystem Dependency Graph (`/ecosystem`): Server-generated interactive SVG node/edge graph + accessible data table showing all public projects and their directed relationships.
  - [PUB-9] Studio-Wide Roadmap (`/roadmap`): Cross-project milestone board grouped by quarter and status with project filters.
  - [PUB-10] Studio-Wide Changelog & Live Pulse (`/changelog`): Release feed + visibility-aware `LiveStream` client island polling `/api/pulse` (`ETag` / `304`).
  - [PUB-11] Global Docs Hub (`/docs`) & Interactive OpenAPI Explorer (`/docs/api`): `/docs` hosts cross-project documentation and **12 seeded studio engineering & operational guides** (each $\ge 400$ words, Flesch reading ease $\ge 55$, grounded in portfolio data with citations and `asAt` timestamps per `AUD-SEO-5` and `AUD-A11-8`); `/docs/api` renders the interactive OpenAPI 3.1 explorer.
  - [PUB-12] Interactive Stack & Metric Explorer (`/tools/stack-explorer`): Interactive calculator and filter tool where users select languages, categories, or divisions to compute live portfolio sub-aggregates, health score breakdowns, and percentile rankings (`AUD-DAT-11`).
  - [PUB-13] Live System Status (`/status`): Component states (DB, KV, Blob, AI, GitHub, Webhooks), 90-day uptime bars, sync-run table, webhook delivery table, and AI cache hit-rate.
  - [PUB-14] No-JS Search Fallback (`/search`) & Required Policy Pages (`/privacy`, `/privacy/my-data`, `/terms`, `/accessibility`, `/disclosures`).
  - [PUB-15] SEO & Structured Data: Unique titles ($15$–$65$ chars) and meta descriptions ($50$–$160$ chars), self-referencing canonicals, segmented `/sitemap.xml`, `/robots.txt`, dynamic `next/og` images, and validated JSON-LD (`Organization`, `WebSite`, `SoftwareApplication`, `BreadcrumbList`, `FAQPage`).

5.2 Swiss-Grid Design System & Automated Linting ([DSN-1]–[DSN-14]):
  - [DSN-1] Aesthetic Direction: Linear / Vercel / Raycast Swiss architectural grid—12 columns, `1px` solid `--border` hairlines, high-contrast monochrome surfaces with project-scoped accent tints, zero visual gimmicks.
  - [DSN-2] Semantic HSL Color Tokens (`src/app/globals.css`): Define `:root` (Light) and `.dark` (Dark) CSS variables (`--background`, `--surface`, `--surface-subtle`, `--foreground`, `--muted-foreground`, `--border`, `--border-strong`, `--accent`, `--ring`, `--status-ok`, `--status-warn`, `--status-danger`, `--status-info`). All text/background pairs MUST meet WCAG 2.2 AA ($\ge 4.5:1$ normal text, $\ge 3.0:1$ large text and UI components).
  - [DSN-3] Project-Scoped Accent Isolation: Per-project `accent_hex` is applied via scoped `--project-accent` inline CSS variables on project cards/headers and contrast-clamped for light and dark themes.
  - [DSN-4] Typography: Self-hosted `Geist Sans` (`--font-sans`, weights `400, 500, 600, 700`) and `Geist Mono` (`--font-mono`, weights `400, 500, 600`). Mandatory `tabular-nums` on all metrics, counts, dates, versions, and prices. Minimum font size `12px` (`0.75rem`) for micro-labels/footnotes, `14px` in Admin, `16px` body on public pages.
  - [DSN-5] Grid & Rhythm: `4px` base spacing unit, `1280px` max public container (`1600px` Admin), `24px`/`32px` gutters, `80px`–`120px` desktop section spacing (`56px` mobile).
  - [DSN-6] Radii & Glass Discipline: Allowed functional radii are `0px` (grid cells), `6px` (`rounded-md`), `12px` (`rounded-xl`), and `9999px` (`rounded-full`). Glassmorphism (`backdrop-blur`) is restricted to sticky headers, command palette, bulk bar, and modal overlays with solid `@supports` fallback.
  - [DSN-7] Restrained Motion: `150ms`–`250ms` ease `[0.22, 1, 0.36, 1]`, `<MotionConfig reducedMotion="user">`, and global `@media (prefers-reduced-motion: reduce)` override.
  - [DSN-8] Touch Targets & Focus Visibility: Every standalone interactive control on viewports $\le 768\text{px}$ has bounding box $\ge 44\text{px} \times 44\text{px}$ (`min-h-11 min-w-11` on mobile, per `AUD-UIX-8`), and `:focus-visible` renders a `2px solid var(--ring)` outline with `2px` offset.
  - [DSN-9] Zero-FOUC Theme Switching via `next-themes`.
  - [DSN-10] Multimodal Status Indicators: Every status or health badge renders an icon + text label (never color alone).
  - [DSN-11] Deterministic Seeded SVG Logo Generator (`src/lib/brand/fallback-logo.ts`): `xmur3` + `mulberry32` PRNG generating a valid, sanitized `64x64` geometric glyph from any slug.
  - [DSN-12] Banned Anti-Patterns: Zero Three.js, React Three Fiber, WebGL, GSAP, Lenis, custom cursors, film grain, or banned marketing clichés (`"revolutionize"`, `"unleash"`, `"next-gen synergy"`, `"guaranteed results"`).
  - [DSN-13] Automated Design Linter (`tools/design-lint.ts`): Fails if any file in `src/` imports banned libraries, uses raw hex literals in `src/components/` or `src/app/` (outside `globals.css`), uses bare `outline-none` without `focus-visible:ring-*`, uses font weights outside `400, 500, 600, 700`, or omits reduced-motion rules.
  - [DSN-14] Negative-Control Fixtures (`tests/fixtures/design-violations/`): Verified by `tests/unit/design-lint.test.ts` (`AUD-TQ-5`).

---

SECTION 6. AGENT-NATIVE SURFACES, MCP SERVER, SCOPED ADMIN API, WEBHOOKS & AI COPILOT

6.1 Machine-Readable Discovery & Markdown Routes ([AGT-1]–[AGT-6]):
  - [AGT-1] `/AGENTS.md` & `/.well-known/AGENTS.md`: Dynamic agent operating guide listing all discovery URLs, Markdown routes, section slicing parameters, MCP tools, and Admin API conventions.
  - [AGT-2] `/.well-known/agent.json` & `/.well-known/api-catalog`: Structured JSON agent capability manifest and RFC 9727 API catalog linking to `/api/openapi.json` and `/api/mcp`.
  - [AGT-3] `/llms.txt` & `/llms-full.txt` (plus `/.well-known/*` aliases): Compact directory map and complete Markdown bundle of all public projects, metrics, docs, releases, and roadmaps.
  - [AGT-4] `/sitemap.md` & `/.well-known/sitemap.md`: Semantic Markdown sitemap with section summaries and token estimates.
  - [AGT-5] Dedicated `.md` Routes & `Accept: text/markdown` Negotiation: `/projects.md`, `/projects/[slug].md`, `/changelog.md`, `/roadmap.md` return `text/markdown; charset=utf-8` with `X-Content-Token-Estimate`. Sending `Accept: text/markdown` or `X-Agent-Client: true` to `/`, `/projects`, `/projects/[slug]`, `/changelog`, or `/roadmap` serves the Markdown representation directly.
  - [AGT-6] Section Index & Token-Budget Slicing: `GET /projects/[slug].md?sections` returns the section index with token estimates; `GET /projects/[slug].md?section={id}&tokenBudget={n}` returns only the requested section truncated cleanly at paragraph/fence boundaries within `n` tokens.

6.2 Model Context Protocol (MCP) Server (`/api/mcp`, `/mcp`, `/.well-known/mcp`) ([AGT-7], [AGT-8]):
To satisfy `AUD-FUN-8` and `AUD-DAT-6` with first-class MCP support:
  - [AGT-7] Standards-Compliant JSON-RPC 2.0 MCP Endpoint (`src/lib/mcp.ts` & `/api/mcp`): Supports MCP methods `initialize`, `tools/list`, `tools/call`, `resources/list`, and `resources/read` over HTTP `POST` (and discovery `GET`).
  - [AGT-8] Five Typed MCP Tools (validated by Zod, never logging request bodies per `AUD-FUN-8`):
    1. `list_projects`: Filters public projects by `division`, `status`, `language`, or `query`; returns canonical project summaries, exact metrics (`starsCount`, `commits30d`, `healthScore`, `healthGrade`, `starsPercentile`), canonical URLs, and `asOf` ISO timestamp.
    2. `get_project`: Input `{ slug, section?, tokenBudget? }`. Returns the full public project snapshot, computed metrics, relationships, latest release, and requested Markdown section with `asOf` and source citations. Returns clean MCP error (`code: -32004`) if the project is non-public or unknown (suppression behavior).
    3. `search_portfolio`: Input `{ query, limit? }`. Searches across public projects, documentation pages, and releases using the Fuse.js index.
    4. `get_portfolio_metrics`: Input `{ division? }`. Returns the studio-wide aggregate metrics (`computePortfolioAggregates`) matching `/`, `/api/health`, and CSV/JSON exports identically.
    5. `propose_project_update`: Input `{ bearerToken, projectSlug, title, rationale, patch }`. Authenticates `bearerToken` against `api_tokens` and stages a human-reviewed proposal in `pending_proposals`.

6.3 Scoped Agent Admin REST API & OpenAPI 3.1 ([AGT-9]–[AGT-11]):
  - [AGT-9] Scoped Bearer Authentication (`fnd_live_*`): SHA-256 hashed lookup in `api_tokens`, constant-time comparison, role + scope verification (`read:projects`, `write:projects`, `publish:projects`, `manage:docs`, `manage:releases`, `manage:roadmap`, `trigger:ai`, `trigger:sync`), and optional `allowed_project_ids_json` restriction.
  - [AGT-10] Dry-Run (`?dryRun=true`), Idempotency (`Idempotency-Key`), & Human Proposal Staging (`require_human_approval = true` or `?propose=true` $\rightarrow$ `202 Accepted` in `pending_proposals`).
  - [AGT-11] OpenAPI 3.1 Specification (`src/lib/openapi.ts` served at `/api/openapi.json` & `/api/openapi`): Documenting every public and admin route, request/response schema, and error envelope (`application/problem+json` / `{ error: { code, message, details?, requestId } }`).

6.4 In-Admin AI Copilot & Webhooks ([AI-1]–[AI-9], [WHK-1]–[WHK-5]):
  - [AI-1] Provider Abstraction (`OpenAIProvider`, `AnthropicProvider`, `GroqProvider`, `MockAIProvider`).
  - [AI-2] Single Prompt Registry (`src/lib/ai/prompts.ts`) with `PROMPT_VERSION`; deterministic cache key `sha256(task:inputHash:PROMPT_VERSION:provider:model)` stored in `ai_runs`.
  - [AI-3] Prompt-Injection Defense: Strip comments, truncate to 12k chars, wrap in `<untrusted_source_data>` delimiters.
  - [AI-4] Five Copilot Tasks: `copywriter`, `seo`, `logo_svg` (passed through `sanitizeSvg()`), `release_notes`, and `doc_summary`.
  - [AI-5] Zod output validation with up to 2 repair retries before deterministic fallback.
  - [AI-6] Daily USD Cost Guard (`site_settings.ai_daily_budget_usd`) halting live LLM calls when reached.
  - [AI-7] Mandatory Human Diff Drawer in Admin UI before applying AI suggestions.
  - [AI-8] CLI Enrichment Runner (`pnpm enrich`).
  - [AI-9] Grounded Output Rule: Never invent unverified statistics, testimonials, or legal/compliance guarantees.
  - [WHK-1] Inbound GitHub Webhook (`/api/webhooks/github`): `503` when `GITHUB_WEBHOOK_SECRET` unset; `401` on invalid `X-Hub-Signature-256` (`timingSafeEqual`); `200 duplicate` on replayed `X-GitHub-Delivery`; `202` on valid `push`/`release`/`repository`, updating unlocked project fields and revalidating caches.
  - [WHK-2] Inbound Deploy Webhook (`/api/webhooks/deploy`): HMAC verification via `DEPLOY_WEBHOOK_SECRET` + `X-Foundry-Delivery` idempotency.
  - [WHK-3] Outbound Signed Webhooks (`webhooks_outbound`) with `X-Foundry-Signature-256` and SSRF target validation.
  - [WHK-4] Webhook Simulator CLI (`pnpm webhook:simulate`).
  - [WHK-5] Scheduled Job Idempotency: Double-invoking `processScheduledPublications()` or `syncAllGitHubProjects()` with the same clock state produces zero duplicate revisions, releases, or emails (`AUD-COD-8`).

---

SECTION 7. SECURITY, PRIVACY, GDPR & COMPLIANCE

7.1 Security Hardening ([SEC-1]–[SEC-13]):
  - [SEC-1] Strict Security Headers (`src/lib/security/headers.ts`): CSP (`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`), HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and `Cache-Control: no-store, private` on all `/admin/*` and `/api/v1/admin/*` responses (`AUD-PRF-7`, `AUD-SEC-2`).
  - [SEC-2] Password Hashing (PBKDF2-SHA512 210k iterations, 16B salt) + RFC 6238 TOTP MFA + 8 hashed single-use recovery codes + `HttpOnly; SameSite=Lax` session cookies.
  - [SEC-3] 5-Role RBAC (`owner`, `admin`, `editor`, `contributor`, `viewer`) + Token Scope guard enforced via `requireAuth()` on every admin route and action.
  - [SEC-4] CSRF protection (`Origin`/`Host` match + `X-Requested-With` header) on all cookie-authenticated state-changing requests.
  - [SEC-5] Isomorphic XML-Mode SVG Sanitizer (`src/lib/security/sanitize-svg.ts`) with strict element/attribute allowlist, rejecting scripts, `foreignObject`, `use`, `style`, `on*` handlers, XXE `<!ENTITY>`, external URLs, depth $> 6$, or size $> 16\text{ KB}$, applied on both write and read.
  - [SEC-6] Markdown Sanitization (`rehype-sanitize`) & `isSafeUrl()` URL validator.
  - [SEC-7] `AES-256-GCM` Envelope Encryption (`v1:<iv>:<tag>:<ciphertext>`) for waitlist PII, TOTP secrets, and webhook secrets, with key rotation (`pnpm security:rotate-keys`).
  - [SEC-8] SSRF Guard (`assertSafeExternalUrl()`) blocking private IPv4/IPv6 ranges, loopback, and cloud metadata `169.254.169.254`.
  - [SEC-9] Parameterized Drizzle queries & strict visibility/IDOR filters.
  - [SEC-10] Constant-time `crypto.timingSafeEqual` on all secret/hash comparisons.
  - [SEC-11] Secret & Bundle Scanner (`tools/security-scan.ts`) verifying zero secrets in git tree, history, or `.next/static/`.
  - [SEC-12] Hostile Input & HTTP Method Guard (`src/lib/api.ts`): Rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`), deeply nested JSON (depth $> 16$), oversized payloads ($> 1\text{ MB}$ JSON), null bytes, and unexpected HTTP methods (`405 Method Not Allowed` with `Allow` header) using consistent `{ error: { code, message, requestId } }` responses (Appendix B & C).
  - [SEC-13] CSV Formula-Injection Protection: Any string cell in CSV exports starting with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with a single quote `'` so spreadsheet formulas never execute (Appendix B5).

7.2 Privacy, GDPR & Policy Compliance ([PRIV-1]–[PRIV-6], [CMP-1]–[CMP-5]):
  - [PRIV-1] Zero Non-Essential Cookies or Third-Party Requests before consent; honors `Sec-GPC: 1` (Global Privacy Control) header and `navigator.globalPrivacyControl`.
  - [PRIV-2] Cookieless First-Party Analytics (`analytics_rollups`) storing only daily aggregates; raw IPs are never stored (hashed with daily rotating salt).
  - [PRIV-3] Waitlist Double Opt-In & Blind Indexing: Waitlist signups encrypt email with `AES-256-GCM`, index by HMAC-SHA256 `email_blind_index`, send a confirmation/unsubscribe link to the configured email driver (`.data/mailbox/` in zero-env mode), and suppress unsubscribed entries (`AUD-CMP-5`).
  - [PRIV-4] Self-Service GDPR Export & Erasure (`/privacy/my-data` & `/api/waitlist`): Instant JSON export and complete erasure by email across all waitlist records.
  - [PRIV-5] Transactional Studio Backup & Restore (`pnpm db:backup` & `pnpm db:restore`) with SHA-256 manifest verification.
  - [CMP-1] Required Disclaimers & Transparency: Every project page, interactive calculator (`/tools/stack-explorer`), and documentation guide displays an accurate `asAt` timestamp and data-source attribution; `/disclosures` documents AI-assisted copywriting review and affiliate/monetization labeling rules (`AUD-CMP-2`, `AUD-CMP-3`).
  - [CMP-2] `THIRD_PARTY.md` & License Audit (`pnpm license:audit`): Lists every npm dependency, self-hosted font (`Geist`), and icon set (`Lucide`) with its SPDX license; fails if any copyleft (`GPL`/`AGPL`) dependency is bundled.
  - [CMP-3] Content & Readability Guard (`pnpm content:scan` -> `tools/content-scan.ts`): Verifies all 12 seeded studio guides achieve Flesch reading ease $\ge 55$, zero banned marketing/guarantee phrases, and zero leaked template strings (`undefined`, `NaN`, `[object Object]`, `TODO`, `FIXME`, `lorem`, `{{`, `}}`).
  - [CMP-4] Legal-Gating on Tier B Flags: Enforces `docs/legal-review-signed.json` check before `enablePaidCheckout` or `enableExternalAds` can be enabled (`AUD-CMP-8`).
  - [CMP-5] Honest Accessibility Statement (`/accessibility`): Documents WCAG 2.2 AA conformance, keyboard shortcuts, and test coverage (`AUD-A11-9`).

---

SECTION 8. VERIFICATION TIERS, AUDIT SCRIPTS & CROSS-SURFACE CONSISTENCY

8.1 Required `package.json` Verification & Audit Scripts ([VER-1]–[VER-12]):
Every script below MUST be implemented and runnable with a single command on Windows and POSIX:
  - [VER-1] `pnpm verify:fast` (H7 — run at the end of EVERY build and audit phase):
    Executes sequentially: `pnpm typecheck` $\rightarrow$ `pnpm lint` $\rightarrow$ `pnpm test` (Vitest unit, property-based `fast-check`, and integration tests) $\rightarrow$ `pnpm design:lint` $\rightarrow$ `pnpm content:scan` $\rightarrow$ `pnpm license:audit` $\rightarrow$ `pnpm req:check` $\rightarrow$ `pnpm hygiene:ps`. Writes logs to `evidence/verify-fast.log`.
  - [VER-2] `pnpm verify:browser` (H7 — run at UI phases P7, P8, P9):
    Builds/starts the server and runs Playwright + `@axe-core/playwright` across the 3 core viewports (`360x740`, `768x1024`, `1440x900`) in `en`, followed by `pnpm hygiene:ps`. Writes logs to `evidence/verify-browser.log`.
  - [VER-3] `pnpm verify:full` (H7 — run at P10, P11 before `DONE_CODE.flag`, and 3x in A13 before `AUDIT_PASSED.flag`):
    Executes `pnpm verify:fast` $\rightarrow$ `pnpm build` $\rightarrow$ `pnpm security:scan` $\rightarrow$ `pnpm bundle:check` $\rightarrow$ Playwright across all 6 viewports (`360x740`, `390x844`, `768x1024`, `1280x800`, `1440x900`, `1920x1080`) and configured browsers (Chromium, Firefox, WebKit) $\rightarrow$ performance/Lighthouse & load checks $\rightarrow$ privacy/cookie-before-consent proofs $\rightarrow$ `pnpm req:check --strict` $\rightarrow$ `pnpm hygiene:ps`.
  - [VER-4] `pnpm verify`: Alias for `pnpm verify:full`.
  - [VER-5] `pnpm verify:live`: Prepared smoke suite for live Turso, Upstash, R2, Resend, and LLM keys when provided by the owner.
  - [VER-6] `pnpm report` & `pnpm manifest:check`:
    - `pnpm report` (`tools/report.ts`) generates `VERIFICATION_REPORT.md` from `requirements.yml`, `STATE.json`, and `evidence/`.
    - `pnpm manifest:check` (`tools/manifest-check.ts`) verifies `.env.example` parity with `src/lib/config.ts`, lockfile consistency, and non-empty timestamped evidence files.
  - [VER-7] `pnpm audit:check` & `pnpm audit:report` (AUD-STT-2):
    - `pnpm audit:check` (`tools/audit-check.ts`) verifies every `[AUD-*]` ID from `AUDIT.md` is in `audit-requirements.yml` with an existing verifier and valid status, verifies `docs/audit/traceability.csv` covers 100% of `BRIEF.md` IDs with implementing files and tests, and verifies `AUDIT_FINDINGS.yml` has zero unverified S0–S3 findings.
    - `pnpm audit:report` (`tools/audit-report.ts`) generates `AUDIT_REPORT.md` from `audit-requirements.yml`, `AUDIT_FINDINGS.yml`, and `AUDIT_STATE.json`.
  - [VER-8] All 13 `pnpm audit:*` Tool Scripts (AUD-TLS-2):
    1. `pnpm audit:coverage`: Runs Vitest with `@vitest/coverage-v8`, enforcing $\ge 90\%$ branch coverage on core pure logic (`src/lib/math.ts`, `src/lib/security/*`, `src/lib/brand/*`, `src/lib/config.ts`) and $\ge 80\%$ line coverage overall (`AUD-TQ-1`).
    2. `pnpm audit:mutation`: Runs `tools/audit-mutation.ts` against core pure logic modules (`src/lib/math.ts`, `src/lib/security/sanitize-svg.ts`, `src/lib/security/ssrf.ts`), verifying mutation score $\ge 75\%$ (threshold $\ge 70\%$) and zero surviving boundary mutants (`AUD-TQ-2`).
    3. `pnpm audit:crawl`: Runs `tools/audit-crawl.ts` crawling 100% of URLs in `/sitemap.xml` and `docs/audit/route-inventory.json`, asserting every check in `AUDIT.md` Appendix A (`AUD-FUN-2`, `AUD-FUN-3`).
    4. `pnpm audit:a11y`: Runs `@axe-core/playwright` across every page type, tool state, modal, and theme + dumps accessibility trees (`AUD-A11-1`–`AUD-A11-4`).
    5. `pnpm audit:perf`: Audits bundle budgets ($\le 165\text{ KB}$ gz First-Load JS), response timings, LCP $< 2.0\text{s}$, CLS $< 0.05$, INP $< 200\text{ms}$, and 500-iteration memory/DOM soak stability (`AUD-PRF-1`–`AUD-PRF-5`).
    6. `pnpm audit:load`: Runs `tools/audit-load.ts` driving 50 req/sec for 60s (asserting $p_{95} < 250\text{ms}$, `0` errors) and a 200 req/sec spike for 20s (asserting clean `429` rate-limiting with `0` `500` errors) (`AUD-PRF-4`).
    7. `pnpm audit:security`: Runs Appendix B hostile corpus + Appendix C HTTP method/header probes + CSP/header checks + `madge` circular-dep check + `knip` dead-code check (`AUD-COD-2`, `AUD-COD-3`, `AUD-SEC-2`–`AUD-SEC-14`).
    8. `pnpm audit:links`: Verifies 100% of internal links resolve `200 OK` without redirect chains and external links have valid `rel` attributes (`AUD-FUN-2`, Appendix A6).
    9. `pnpm audit:seo`: Validates sitemaps, canonicals, unique titles/descriptions, heading hierarchy, click depth $\le 4$, and JSON-LD schemas (`AUD-SEO-1`–`AUD-SEO-10`).
    10. `pnpm audit:secrets`: Runs `tools/security-scan.ts` across working tree, git history (`git log -p`), and `.next/` build artifacts (`AUD-SEC-7`).
    11. `pnpm audit:sbom`: Generates CycloneDX v1.5 JSON SBOM to `evidence/audit/sbom/sbom.cdx.json` and runs dependency vulnerability audit (`AUD-CLN-5`, `AUD-SEC-8`).
    12. `pnpm audit:flaky`: Executes unit, integration, and API suites 3 consecutive times in randomized order (`--sequence.shuffle`) asserting 100% identical pass counts (`AUD-TQ-6`, `AUD-TQ-7`).
    13. `pnpm audit:chaos`: Runs `tools/audit-chaos.ts` executing all Appendix D failure scenarios (unwritable KV fallback, corrupted JSON payload recovery, AI budget exhaustion, webhook replay/skew, expired admin token, double cron fire, backup/restore drill) (`AUD-OPS-1`–`AUD-OPS-6`).
  - [VER-9] Cross-Surface Consistency & Independent Re-Derivation (`pnpm audit:consistency` -> `tools/audit-consistency.ts`):
    - Implements an independent raw-SQL re-derivation of every project and studio metric (`healthScore`, `healthGrade`, `starsPercentile`, `velocityDeltaPct`, `totalStars`, `totalCommits30d`, `meanHealthScore`) and compares it against production outputs across all projects and metric cells (`AUD-DAT-1`).
    - Verifies that for every public project and portfolio metric cell ($> 100$ cells total), the exact same values appear on: (1) HTML page, (2) JSON-LD block, (3) REST API (`/api/v1/admin/projects` / `/api/health`), (4) MCP tool response (`list_projects` / `get_project` / `get_portfolio_metrics`), (5) Markdown route (`/projects/[slug].md` & `/llms.txt`), (6) CSV/JSON download (`/projects?format=csv|json`), (7) `/tools/stack-explorer` output, and (8) OG image metadata parameters (`AUD-DAT-6`, Appendix F).

---

SECTION 9. STAGED BUILD PHASES (`P0`–`P11`) & AUDIT PHASES (`A0`–`A13`)

9.1 Build Mode DAG (`Phase-Builder` + `Gatekeeper-Sync`):
At the end of EVERY build phase, `Gatekeeper-Sync` runs the specified verification tier, updates `requirements.yml` and `STATE.json`, runs `pnpm report` to regenerate `VERIFICATION_REPORT.md`, runs `pnpm hygiene:ps`, and commits to git.

  - **Phase `P0` — Harness, State Files, Requirements Registry & Verification Tooling**:
    - Create `AGENTS.md`, `.github/copilot-instructions.md`, `STATE.json`, `requirements.yml` (transcribing 100% of `[ID]` tokens from `BRIEF.md`), `DECISIONS.md`, `OWNER_TODO.md`, `THIRD_PARTY.md`, and `RUNBOOK.md`.
    - Initialize `package.json`, `tsconfig.json`, `eslint.config.mjs`, `tailwind.config.ts`, and build `tools/req-check.ts`, `tools/manifest-check.ts`, `tools/report.ts`, `tools/design-lint.ts` (with negative-control fixtures in `tests/fixtures/design-violations/`), `tools/content-scan.ts`, `tools/license-audit.ts`, `tools/security-scan.ts`, `tools/bundle-check.ts`, `tools/kill-orphans.ts`, and `tools/cleanroom-sync.ts`.
    - **Gate**: `pnpm verify:fast` green (`design-lint` catches all negative controls; `req:check` confirms 100% ID transcription).

  - **Phase `P1` — Config, Pure Math, Pluggable KV/Blob Drivers & Security Primitives**:
    - Implement `src/lib/config.ts`, `src/lib/types.ts`, `src/lib/math.ts`, `src/lib/kv/{index,memory,file,upstash}.ts`, `src/lib/blob/{index,local,s3,memory}.ts`, `src/lib/brand/fallback-logo.ts`, and `src/lib/security/{headers,sanitize-svg,sanitize-md,crypto,ssrf,rate-limit,webhook-sig}.ts`.
    - Write unit & property-based (`fast-check` $\ge 1,000$ cases) tests in `tests/unit/` covering `math.ts`, `config.ts`, `kv`, `blob`, `sanitize-svg`, `sanitize-md`, `crypto`, `ssrf`, `rate-limit`, and `design-lint`.
    - **Gate**: `pnpm verify:fast` green; $\ge 90\%$ branch coverage on `src/lib/math.ts` and `src/lib/security/*`.

  - **Phase `P2` — Relational Database Schema, Migrations & Seeded Portfolio**:
    - Implement all 20 tables in `src/lib/db/schema.ts`, `src/lib/db/index.ts`, `src/lib/db/migrate.ts`, SQL migrations in `drizzle/`, and `src/lib/seed/` (Atelier Foundry studio profile + 8 public/unlisted sample projects + 1 private draft edge-case project + 24 docs + 18 releases + 20 roadmap items + 10 relationships + 12 studio engineering guides).
    - **Gate**: `pnpm verify:fast` green; zero-env database migration and idempotent seeding verified.

  - **Phase `P3` — Core Services, Revisions, Drafts, Redirects & Cached Data Layer**:
    - Implement `src/lib/services/` (projects CRUD, fractional reorder, working drafts, scheduled publishing, immutable revisions, diffing, 1-click rollback, automatic `308` slug redirects, docs, releases, roadmap, directed relationships, CSV/JSON exports, backup/restore) and `src/lib/data/` (`unstable_cache` + tag revalidation).
    - Write integration tests in `tests/integration/projects-crud.test.ts`, `drafts-revisions-rollback.test.ts`, `docs-releases-roadmap-relations.test.ts`, and `project-visibility-idor.test.ts`.
    - **Gate**: `pnpm verify:fast` green.

  - **Phase `P4` — Auth, TOTP MFA, RBAC, Scoped Agent Tokens & Proposals Queue**:
    - Implement `src/lib/auth/{password,session,totp,tokens,rbac,csrf}.ts`, `src/lib/email/{index,local-mailbox,resend}.ts`, `/api/auth/*` routes, and the `pending_proposals` human-in-the-loop workflow.
    - Write `tests/integration/rbac-and-scopes.test.ts` and `tests/integration/csrf-protection.test.ts`.
    - **Gate**: `pnpm verify:fast` green.

  - **Phase `P5` — AI Copilot, GitHub Sync, Webhooks, REST API & MCP Server**:
    - Implement `src/lib/ai/` (`prompts.ts`, providers, cost guard, repair retries), `src/lib/github/`, `src/lib/mcp.ts` (`/api/mcp`), `src/lib/openapi.ts` (`/api/openapi.json`), `/api/webhooks/{github,deploy}`, `/api/v1/admin/*`, `/api/health`, `/api/pulse`, `/api/search-index`, `/api/waitlist`, `/api/telemetry`, and `/api/media/[...key]`.
    - Write `tests/integration/ai-copilot-and-cache.test.ts`, `tests/integration/webhooks-security.test.ts`, `tests/integration/mcp-and-openapi.test.ts`, and `tests/integration/gdpr-data-rights.test.ts`.
    - **Gate**: `pnpm verify:fast` green.

  - **Phase `P6` — Agent-Friendly Discovery & Markdown Content Negotiation**:
    - Implement `/AGENTS.md`, `/.well-known/{agent.json,api-catalog,mcp,llms.txt,sitemap.md}`, `/llms.txt`, `/llms-full.txt`, `/sitemap.md`, `.md` routes (`/projects.md`, `/projects/[slug].md` with `?sections` & `?section=&tokenBudget=`, `/changelog.md`, `/roadmap.md`), and `Accept: text/markdown` content negotiation.
    - Write `tests/integration/agent-surfaces.test.ts` and `tests/integration/white-label-rebrand.test.ts`.
    - **Gate**: `pnpm verify:fast` green.

  - **Phase `P7` — Design System, Shared Primitives & Public Website**:
    - Implement `src/app/globals.css`, `src/components/ui/*`, `src/components/shared/*`, `src/components/public/*`, and all public routes under `src/app/(public)/` (`/`, `/projects`, `/projects/[slug]`, `/projects/[slug]/docs/[[...docSlug]]`, `/projects/[slug]/changelog`, `/division/[divisionSlug]`, `/ecosystem`, `/roadmap`, `/changelog`, `/docs`, `/docs/api`, `/tools/stack-explorer`, `/status`, `/search`, `/accessibility`, `/disclosures`, `/privacy`, `/privacy/my-data`, `/terms`, `sitemap.ts`, `robots.ts`, `manifest.ts`, `opengraph-image.tsx`).
    - **Gate**: `pnpm verify:fast` and `pnpm verify:browser` green.

  - **Phase `P8` — Admin Control Center UI/UX (`/admin/*`)**:
    - Implement `src/components/admin/*` and all routes under `src/app/(admin)/admin/`: `/admin/login`, `/admin` (Overview), `/admin/projects` (Table + Inline Edit, Kanban, Bento Composer, Bulk Action Bar), `/admin/projects/new`, `/admin/projects/[id]` (6-Tab Studio + Draft Diff Drawer + AI Proposal Drawer), `/admin/projects/[id]/{docs,releases,roadmap,relations,revisions}`, `/admin/divisions`, `/admin/media`, `/admin/proposals`, `/admin/analytics`, `/admin/activity`, `/admin/webhooks`, `/admin/tokens`, `/admin/team`, `/admin/settings`, and `/admin/dev-mailbox`.
    - **Gate**: `pnpm verify:fast` and `pnpm verify:browser` green.

  - **Phase `P9` — E2E Playwright Suite, Cross-Browser, 6-Viewport Visual & WCAG 2.2 AA Audit**:
    - Implement comprehensive E2E tests in `tests/e2e/public-and-admin.spec.ts` and `tests/e2e/a11y-and-responsive.spec.ts` covering all public routes, interactive tools, admin CRUD/inline-edit/draft/publish/rollback flows, keyboard-only navigation, 6 viewports (`360x740` to `1920x1080`), and `@axe-core/playwright`.
    - **Gate**: `pnpm verify:browser` green with `0` serious/critical axe violations and `0` horizontal overflow.

  - **Phase `P10` — Audit Tooling Preparation, Operational Scripts, CI & Documentation**:
    - Implement `tools/audit-*.ts` scripts (`audit-check.ts`, `audit-report.ts`, `audit-mutation.ts`, `audit-crawl.ts`, `audit-load.ts`, `audit-consistency.ts`, `audit-sbom.ts`, `audit-chaos.ts`), `scripts/{db-backup,db-restore,rotate-keys,ai-enrich-cli,simulate-webhook}.ts`, `.github/workflows/{ci.yml,audit-full.yml}`, `Dockerfile`, `docker-compose.yml`, `README.md`, `RUNBOOK.md`, `THIRD_PARTY.md`, and `OWNER_TODO.md`.
    - **Gate**: `pnpm verify:full` green.

  - **Phase `P11` — Final Build Gate & `DONE_CODE.flag`**:
    - Run `pnpm verify:full` from a clean build state, verify all conditions in Section 10.1 hold, regenerate `VERIFICATION_REPORT.md` via `pnpm report`, write `DONE_CODE.flag` in the repository root, commit to git HEAD, and immediately transition to Audit Phase `A0`.

9.2 Audit Mode DAG (`CleanRoom-Auditor` + `Gatekeeper-Sync`, after `DONE_CODE.flag` exists):
Execute phases `A0` through `A13` strictly per `AUDIT.md`. After EVERY audit phase, `Gatekeeper-Sync` verifies all phase `AUD-*` IDs are `PASS` (or `BLOCKED_OWNER`), confirms `pnpm verify:fast` exits `0`, runs `pnpm audit:report`, runs `pnpm cleanroom:sync` to copy all clean-room files back to the primary repository root, runs `pnpm hygiene:ps`, and commits to the primary git HEAD.

  - **Phase `A0`**: Create clean-room worktree (`.cleanroom/audit-worktree`), install with `--frozen-lockfile`, verify byte-reproducible builds (`AUD-CLN-3`), generate `docs/audit/feature-inventory.md` and `docs/audit/traceability.csv`, initialize `AUDIT_STATE.json`, `audit-requirements.yml`, `AUDIT_FINDINGS.yml`, and verify `pnpm req:check` + `pnpm manifest:check`.
  - **Phase `A1`**: Test-Suite Quality (`AUD-TQ-1`..`10`) — run `pnpm audit:coverage` ($\ge 90\%$ branch on core pure logic, $\ge 80\%$ line overall), `pnpm audit:mutation` ($\ge 70\%$ mutation score), assertion density scan, negative controls, `pnpm audit:flaky` (3x randomized runs), and `fast-check` property tests (1,000 cases).
  - **Phase `A2`**: Code & Architecture (`AUD-COD-1`..`10`) — strict TS/ESLint, `madge` circular check, `knip` dead-code scan, error/timeout review, `docs/audit/input-inventory.md`, startup config validation, log privacy review, and webhook/cron double-fire idempotency tests.
  - **Phase `A3`**: Data, Calculations & Logic (`AUD-DAT-1`..`12`) — run `pnpm audit:consistency` (independent SQL re-derivation of all project/studio metrics + cross-surface consistency across HTML, JSON-LD, REST API, MCP, Markdown, CSV/JSON export, `/tools/stack-explorer`, and OG metadata), boundary matrix, 30 hand-checked examples in `docs/audit/calculation-examples.md`, DST/leap-year clock injection tests, and data-version lifecycle rollback tests.
  - **Phase `A4`**: Functional End-to-End & Full Site Crawl (`AUD-FUN-1`..`15`) — generate `docs/audit/route-inventory.json`, run `pnpm audit:crawl` across 100% of routes asserting Appendix A, run Appendix B hostile input matrix across all tools/forms, OpenAPI schema fuzzing, MCP client conformance (`AUD-FUN-8`), local mailbox email flow, admin RBAC/CSRF probes, Tier B flag gating, and cross-browser tests.
  - **Phase `A5`**: UI/UX & Design (`AUD-UIX-1`..`15`) — computed style audit, 7-viewport screenshot matrix (`360x740` to `1920x1080`), 320px–1920px 40px-step overflow sweep, `docs/audit/visual-qa-log.md`, `docs/audit/heuristics.md` ($\ge 4.0$ average score), 4G task walkthrough timings, `cspell` microcopy check, email 600px rendering, and component consistency report.
  - **Phase `A6`**: Accessibility (`AUD-A11-1`..`9`) — `pnpm audit:a11y`, WCAG 2.2 AA manual checklist in `docs/audit/a11y-conformance.md`, keyboard-only journey completion, accessibility tree snapshots, `aria-live` polite announcement verification, SVG/chart table alternatives, and `/accessibility` accuracy.
  - **Phase `A7`**: Performance & Scalability (`AUD-PRF-1`..`9`) — `pnpm audit:perf`, `pnpm audit:load` (50 rps sustained + 200 rps spike), 500-iteration memory/DOM soak test, slow-3G/offline resilience, `Cache-Control` / `ETag` / `Vary` verification, and `docs/audit/perf-report.md`.
  - **Phase `A8`**: Security & Privacy (`AUD-SEC-1`..`15`) — write `docs/audit/threat-model.md` (STRIDE + OWASP ASVS L2), run `pnpm audit:security` (Appendix B & C probes, SSRF, prototype pollution, ReDoS, production dev-login lockdown proof, rate-limit enumeration resistance), `pnpm audit:secrets`, `pnpm audit:sbom`, GPC/cookie-before-consent verification, and `docs/audit/security-assessment.md`.
  - **Phase `A9`**: SEO & Content (`AUD-SEO-1`..`10`) — run `pnpm audit:seo` & `pnpm audit:links`, generate `docs/audit/seo-report.md` (click depth $\le 4$, zero orphans, JSON-LD validation, page similarity check, Flesch reading ease $\ge 55$, `noindex` hygiene).
  - **Phase `A10`**: Compliance & Policy Conformance (`AUD-CMP-1`..`10`) — generate `docs/audit/compliance-matrix.md` proving every Section 12 "DO NOT" rule is obeyed, disclaimer visibility, Tier B legal-gate enforcement proof, double opt-in & unsubscribe suppression, and `THIRD_PARTY.md` completeness.
  - **Phase `A11`**: Operations & Resilience (`AUD-OPS-1`..`10`) — run `pnpm audit:chaos` (Appendix D scenarios D1–D8), execute full clean-room backup & restore drill (`pnpm db:backup` $\rightarrow$ `pnpm db:restore`), rehearse revision and deployment rollback, walk through `RUNBOOK.md` literally, and write `docs/audit/ops-resilience-report.md`.
  - **Phase `A12`**: Live & Integration Verification (`AUD-LIV-1`..`5`) — execute live smoke checks if cloud credentials exist; otherwise mark live-only items `BLOCKED_OWNER` with test-double proofs and verify `pnpm verify:live` readiness.
  - **Phase `A13`**: Final Regression & Release Gate (`AUD-REG-1`..`9`) — execute **three consecutive clean-checkout full runs** (`pnpm verify:full` + all `pnpm audit:*` scripts + `pnpm audit:check`) asserting 100% identical green results, generate `docs/audit/release-notes.md`, tag `release-candidate`, sync all artifacts to the primary repository root, write `AUDIT_PASSED.flag`, and commit to git HEAD.

---

SECTION 10. STRICT DEFINITIONS OF DONE (`DONE_CODE.flag` & `AUDIT_PASSED.flag`)

10.1 `DONE_CODE.flag` Conditions (End of Phase P11):
1. `requirements.yml` contains 100% of bracketed `[ID]` tokens in `BRIEF.md`, each `PASS` (or `BLOCKED_OWNER` for live cloud credentials only), and `pnpm req:check --strict` exits `0`.
2. `pnpm verify:full` exits `0` in zero-env mode with all logs saved under `evidence/`.
3. Only the tracking files permitted by `HARNESS.md` H3 exist in the repository root; `VERIFICATION_REPORT.md` is freshly generated via `pnpm report`.
4. All 20 database tables, 8 public/unlisted seeded projects + 1 private draft project, 12 studio guides, Admin Control Center (`/admin/*`), Public Website, MCP server (`/api/mcp`), and Agent Markdown routes work end to end.

10.2 `AUDIT_PASSED.flag` Conditions (End of Phase A13):
1. `audit-requirements.yml` contains 100% of `[AUD-*]` IDs from `AUDIT.md`, each `PASS` or `BLOCKED_OWNER`, and `pnpm audit:check` exits `0`.
2. `AUDIT_FINDINGS.yml` has zero `OPEN` or unverified `FIXED` findings of severity `S0`–`S3`, and every finding has a passing regression test.
3. Three consecutive clean-checkout runs of `pnpm verify:full` + all `pnpm audit:*` scripts exit `0` with identical results.
4. All 15 audit deliverable documents under `docs/audit/` (`AUD-DLV-2`), `AUDIT_REPORT.md`, and `AUDIT_PASSED.flag` are synced and committed to git HEAD in the primary repository root.

---

SECTION 11. OWNER HANDOFF (`OWNER_TODO.md`) & OPERATIONAL RUNBOOKS (`RUNBOOK.md`)

Document exact, copy-pasteable commands in `OWNER_TODO.md` and `RUNBOOK.md` ([OPS-1]–[OPS-6]):
  - [OPS-1] 60-Second White-Label Rebranding via `/admin/settings` or `PATCH /api/v1/admin/settings`.
  - [OPS-2] Generating `MASTER_ENCRYPTION_KEY` (`openssl rand -hex 32`), `SESSION_SECRET`, `CRON_SECRET`, `GITHUB_WEBHOOK_SECRET`, and `DEPLOY_WEBHOOK_SECRET`.
  - [OPS-3] Connecting optional Turso (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`), Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`), Cloudflare R2 (`R2_*`), Resend (`RESEND_API_KEY`), GitHub PAT (`GITHUB_TOKEN`), and LLM API keys (`GROQ_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`).
  - [OPS-4] Deploying via Vercel or self-hosted `docker compose up -d --build`.
  - [OPS-5] Running `pnpm db:backup`, `pnpm db:restore`, and `pnpm security:rotate-keys`.
  - [OPS-6] Running `pnpm verify:live` after provisioning live cloud credentials.

---

SECTION 12. DO NOT (HARD GUARDRAILS AUDITED IN PHASE A10)

1. Do NOT pause between phases in continuous Captain mode or ask the user questions.
2. Do NOT create unapproved root tracking files outside the exact lists in Section 0.3 (`HARNESS.md` H3 & `AUDIT.md` STT-1).
3. Do NOT leave orphaned `node.exe`, Playwright, or dev-server processes running after a phase gate (`pnpm hygiene:ps` is mandatory).
4. Do NOT leave audit artifacts stranded inside `.cleanroom/audit-worktree`; sync everything back to the primary repository root before committing (`pnpm cleanroom:sync`).
5. Do NOT hard-code studio branding, divisions, or projects in UI components; all surfaces must read from the database.
6. Do NOT import Three.js, React Three Fiber, WebGL, GSAP, or Lenis anywhere in the repository.
7. Do NOT read `process.env` outside `src/lib/config.ts` and `next.config.ts`.
8. Do NOT render unsanitized SVG or Markdown, or evaluate templates with `eval()` / `new Function()`.
9. Do NOT leak non-public (`private`, `unlisted`, unpublished draft, or trashed) project data or counts into public pages, aggregates, sitemaps, `/llms.txt`, or MCP responses.
10. Do NOT store plaintext waitlist emails, plaintext TOTP secrets, or plaintext session/API tokens in the database.
11. Do NOT allow Tier B flags (`enablePaidCheckout`, `enableExternalAds`) to be enabled without `docs/legal-review-signed.json`.
12. Do NOT edit `BRIEF.md` during Audit Mode, weaken any test or threshold, or create `DONE_CODE.flag` / `AUDIT_PASSED.flag` until every exit criterion is verified in the current session.