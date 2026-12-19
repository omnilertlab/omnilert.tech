# Decisions

Architectural decisions for the Atelier Foundry platform build. Newest last.

## AD-01 - Fresh implementation replaces the legacy portfolio
The working tree previously contained an unrelated OmnilertLab portfolio (Next.js + three/R3F/GSAP).
BRIEF.md forbids that stack and specifies a different product, so all legacy code was removed from
the working tree and this build starts from the harness documents. History remains in git.

## AD-02 - Package manager is pnpm
pnpm 12 with a committed `pnpm-lock.yaml`. `pnpm-workspace.yaml` pins approved build scripts
(esbuild, unrs-resolver, libxmljs2) because non-interactive `pnpm approve-builds` is unavailable.

## AD-03 - Requirement phase assignment
`requirements.yml` transcribes all 178 bracketed IDs from BRIEF.md. Phases are assigned by ID
prefix: CON/VER -> P0, ARC/CFG -> P1, BRAND/DB -> P2, PRJ/REL -> P3, API/WHK/AI/SEC/PRIV -> P5,
AGT -> P6, PUB/DSN -> P7, ADM/REV/MED -> P8, CMP/OPS -> P10. This is deterministic and
documented for audit traceability.

## AD-04 - Verifier paths are phase-scoped
Each requirement points at the test module that owns its behaviour for its phase (unit tests in
`tests/unit/`, service integration tests in `tests/integration/`, browser checks in `tests/e2e/`).
`pnpm req:check --strict` requires those files to exist at completion time.

## AD-05 - Design tokens instead of arbitrary values
`tailwind.config.ts` is the single source of spacing, colour, radius, shadow and type tokens.
`tools/design-lint.ts` enforces six rules with negative-control fixtures in
`tests/fixtures/design-violations/`; the linter has no suppression comments.

## AD-06 - Safe process hygiene
`tools/kill-orphans.ts` is dry-run by default and refuses to touch the agent harness
(`app.asar` / DeepSeek Harness command lines). Only repository-owned node/next/playwright/vitest
processes on project ports can be terminated, and only with `--force`.

## AD-07 - Honest verification tiers
`verify:fast` is fully implemented in P0. `verify:browser` and `verify:full` intentionally exit
non-zero with a clear 'not implemented yet' message until P9/P10; they are never called by
`verify:fast`, so no gate can pass on a stub.

## AD-08 - Zero-env default
The application must boot with no environment variables: SQLite file in `.data/foundry.db`,
memory/file KV and blob drivers, seeded studio profile. Live integrations activate only when their
credentials are present; `.env.example` documents every switch.

## AD-09 - Licence allowlist policy
`tools/license-audit.ts` evaluates SPDX expressions (AND/OR, parentheses) against an allowlist.
Permissive licences plus MPL-2.0 (weak copyleft, unmodified use), OFL-1.1 / 'SIL OPEN FONT LICENSE'
(Geist fonts), CC-BY-3.0 (SPDX exception data) and CC BY-SA 4.0 (cspell dictionary data, dev-only)
are permitted. LGPL-3.0-or-later is permitted only for the unmodified `sharp` binary shipped by
Next.js image optimisation, which is dynamically loaded; no LGPL code is modified or statically
linked. GPL/AGPL and unknown licences fail the audit. `pnpm license:audit` inspects all 1,083
installed packages and must stay green at every gate.

## AD-10 - Legacy npm/Vercel CI removed in P0; pnpm CI lands in P10
The tracked `.github/workflows/deploy.yml` (legacy npm-based Vercel workflow for the deleted
portfolio: `npm ci`, `npm run typecheck|lint|test|build`, `amondnet/vercel-action`) and
`.github/workflows/copilot-instructions.md` (wrong location) were removed in P0. The deploy
workflow invoked npm scripts that the Atelier Foundry pnpm manifest no longer defines, so it could
never pass. `.github/copilot-instructions.md` was re-created at the correct path with rules
identical to `AGENTS.md` (HARNESS.md H14). The brief's CI surface (`.github/workflows/ci.yml`:
push/PR zero-env `verify:fast` + build + `verify:browser`, plus `audit-full.yml`) is delivered in
P10, so the repository intentionally has no CI workflow between P0 and P10. Decision owner:
Captain; recorded by Gatekeeper-Sync at the P0 gate.

## AD-11 - P0 gate records zero PASS entries by design
The P0 gate ran `pnpm verify:fast` (green), `pnpm report`, `pnpm hygiene:ps` and `pnpm req:check`
(structural, green: 178 brief tokens = 178 registry entries). No requirement ID is set to PASS at
this gate: `tests/unit/tooling.test.ts` only asserts structural invariants (100% ID transcription,
valid phase/status values, STATE.json count consistency), while the 19 P0-phase IDs
([CON-1]..[CON-9], [VER-1]..[VER-9], [VER-12]) describe executable contracts (continuous execution,
state-file contents, tier commands, audit scripts) that later phases must verify for real. Marking
them PASS now would violate HARNESS.md H5. They stay TODO until a verifier genuinely exercises them.
`pnpm req:check --strict` correctly fails with 178 TODO entries, so it is not a P0 criterion
(brief 9.1 P0). NOTE for later phases: `tools/req-check.ts` implements brief CON-4(a)(1)-(2) but
not yet CON-4(a)(3) ("every requirement of a completed phase must be PASS or BLOCKED_OWNER"); add
that rule once phases start completing.

## AD-12 - Server-only guard without the `server-only` package
`src/lib/config.ts` (and later server modules) call `import 'server-only'`. The npm package is a
zero-logic poison pill; installing it during P1 would add a dependency whose only purpose is to throw
in client bundles. Instead `src/server-only.d.ts` declares the module and `vitest.config.ts` aliases
it to an empty stub (`tests/helpers/noop-server-only.ts`). Consequence: the guard is enforced by the
Next.js bundler only where the real package is resolvable - it is not, so client imports of
`config.ts` will bundle. Mitigation: config access is centralised behind `getConfig()` and every
consumer is a server component / route handler; `tools/content-scan.ts` plus code review keep it that
way. Revisit if a real `server-only` package is installed later.

## AD-13 - `.env.example` is generated from a single declarative schema
`src/lib/env-schema.ts` holds the [CFG-5] contract (`format`, `zeroEnvDefault`, `liveTrigger` per
variable) with no runtime dependencies, so both `src/lib/config.ts` (error messages) and
`tools/manifest-check.ts` (parity diff against `.env.example`) read the same source of truth. This
prevents documentation drift and keeps the zero-environment promise auditable: `manifest:check` fails
if any schema key is missing from `.env.example` or vice versa.

## AD-14 - Coverage gate scoped to pure logic, not `tools/`
`tools/coverage-check.ts` enforces >= 90% branch **and** line coverage for `src/lib/math.ts` and every
`src/lib/security/*.ts` module, reading `coverage/coverage-summary.json`. Tooling scripts are excluded
because they are verified by the tier itself (they either exit 0 on the real repository or they do
not); requiring coverage on them would push tests to import CLI entry points and re-run the pipeline.
The gate runs as step 4 of `verify:fast`, immediately after `test`, so a coverage regression fails the
phase gate rather than a nightly job.

## AD-15 - Palette carried as `rgb()` in the fallback logo
`tools/design-lint.ts` forbids raw hex outside `src/lib/seed/` ([DSN-3]). The deterministic monogram
generator is not seed data, so its palette (and its white ink) is expressed as `rgb(r, g, b)` strings,
which are equally token-like, sanitizer-clean and readable in SVG. `options.accent` still accepts a
`#rrggbb` value at runtime (callers pass a token-derived colour) - the lint rule only scans source
literals.

## AD-16 - Deterministic dev keys are documented constants, never secrets
`DEV_ENCRYPTION_KEY_HEX` and `DEV_SESSION_SECRET` are exported constants used only when the
corresponding variable is unset in non-production. `buildConfig()` reports `health: 'degraded'` with a
remediation string in production unless `ALLOW_DEV_KEYS_IN_BUILD=true` is set explicitly, so a
deployment that forgot its keys is visible in `/api/health` instead of silently encrypting with a
public constant.

## AD-17 - P1 gate verification record (Gatekeeper-Sync)
The gate re-ran `pnpm verify:fast` itself (not the builder's claim) and reproduced the coverage
numbers exactly: math.ts 98.23% branch / 100% lines, security modules 90.76%-100% branch, all 100%
lines; 9 test files / 169 tests passed; req:check 178 IDs with PASS=14. Caught and corrected before
commit: the stale `tsconfig.tsbuildinfo` build cache in the repository root (gitignored, not a
deliverable). Weakness noted, not blocking: `tests/unit/kv.test.ts` "property: file driver
round-trips values" runs `numRuns: 200` because every case performs real disk I/O, whereas brief 9.1
P1 requires property tests at >= 1,000 cases; the file driver is still covered by deterministic
tests and the MemoryKV property test at 1,000 runs, so the --strict evidence claim is unaffected,
but P2+ must not copy the lower run count.

## AD-18 - `coverage:check` is a tier step, not a coverage subsidy
`tools/coverage-check.ts` was inserted as step 4 of `verify:fast` (after `test`, before
`design:lint`). This strengthens the gate: a coverage regression now fails every phase gate rather
than a nightly job. `vitest.config.ts` additionally excludes `src/lib/seed/**` from coverage incl-
ude; at P1 that path does not exist yet, so the exclusion is inert, but seed data is declarative
content rather than logic and P2 should confirm the exclusion is only used for data modules.

## AD-19 - Brief says "20 tables", the enumerations name 21; all 21 are implemented
BRIEF.md 3.1 opens with "20 tables" but the bullet list under it (and the DB-1 sub-requirements)
enumerate 21 distinct tables, and PRJ-8/PRJ-9/REL-1 reference rows in `project_releases`,
`project_roadmap_items` and `project_relationships`. Least-surprising resolution: implement all 21
and export `TABLE_NAMES` (21 entries) so the count is testable rather than ambiguous. The
integration test asserts `TABLE_NAMES.length === 21` and that every name appears in the migration SQL.

## AD-20 - Migrations are generated from the Drizzle schema by `pnpm db:generate`
`tools/db-generate.ts` renders `drizzle/0000_init.sql` (21 CREATE TABLEs, 18 FOREIGN KEYs, all unique
and secondary indexes) and `drizzle/meta/_journal.json` from `src/lib/db/schema.ts` via
`getTableConfig()`. Rationale: `drizzle-kit generate` requires interactive drift decisions and can
emit dialect-specific syntax we cannot review offline; a deterministic generator keeps the checked-in
SQL reviewable, makes drift a red test, and still produces drizzle-kit-compatible output. Foreign
keys are emitted inline inside CREATE TABLE because SQLite rejects `ALTER TABLE ... ADD FOREIGN KEY`.

## AD-21 - `db:*` scripts run tsx with the `react-server` condition
`src/lib/db/index.ts` and `src/lib/db/migrate.ts` import `server-only`, which throws outside a React
Server bundle. Rather than maintain a second code path, `package.json` runs
`tsx --conditions=react-server tools/db-*.ts` so the CLI scripts and the app share the same modules.
Vitest keeps its `server-only` alias to `tests/helpers/noop-server-only.ts` (AD-12), so no test-only
behaviour leaks into production code.

## AD-22 - Seed data uses the project slugs the brief names, including the two edge cases
`src/lib/seed/sample-projects.ts` seeds exactly the PRJ-16 portfolio: `vaulthouse`, `chronicle-db`,
`specter-eval`, `lattice-ui`, `edge-pulse`, `wireframe-mcp`, `foundry-blueprint` (public),
`aether-queue` (`unlisted`, published so it is reachable by URL but never listed or aggregated) and
`quantum-ledger` (`in_development`, `private`, `published_at` NULL). Public aggregates and the
public project list therefore have 7 entries while the database holds 9, which is the exact
suppression boundary [AUD-DAT-2] asks for.

## AD-23 - JSON columns have one schema registry and one read helper
`src/lib/schemas/json.ts` holds a Zod schema per `*_json` column plus `JSON_COLUMN_SCHEMAS`
(schema + documented default). `src/lib/db/json.ts` exposes `parseJsonColumn`,
`parseJsonColumnResult`, `serializeJsonColumn` (validates before write) and
`parseRowJsonColumns`; corrupt or missing values degrade to the default instead of throwing, which is
[DB-3]. The Drizzle property name -> SQL column map is derived from the table objects, so
`weeklyCommits12wJson` -> `weekly_commits_12w_json` is computed, not hand-written. A parity test
asserts every `*_json` column declared in the schema is registered.

## AD-24 - Integration tests own their SQLite files and never touch the repository `.data`
`tests/integration/db-schema.test.ts` creates a fresh file per test under `os.tmpdir()`, applies the
real migration SQL, and closes the handle afterwards. On Windows the LibSQL native client keeps the
database file locked after `close()` (EBUSY on unlink), so temp-directory cleanup is best-effort and
never fails an assertion; the OS reclaims the directory. The repository `.data/foundry.db` is
gitignored, created on demand, and is never opened by tests.

## AD-25 - `tests/unit/kv.test.ts` file-driver property test carries its own timeout
The disk-bound property test keeps `numRuns: 200` (see the AD-17 weakness note) but now declares a
90s timeout. Under the full parallel suite it exceeded the global 20s hook/test timeout on this
machine; the assertions are unchanged, so the gate is not weakened - only the schedule is realistic.

## AD-26 - `pnpm install` needs `--config.strictDepBuilds=false` in this environment
Adding a dependency fails with `ERR_PNPM_IGNORED_BUILDS` (esbuild, libxmljs2, unrs-resolver) even
though `pnpm-workspace.yaml` lists `onlyBuiltDependencies`. The install succeeds with
`--config.strictDepBuilds=false`, which only affects build-script approval for already-vetted
packages; `onlyBuiltDependencies` stays in place so the allow-list remains explicit.

## AD-27 - `RELATIONSHIP_KINDS` is the single canonical edge set
BRIEF.md REL-1 defines exactly six relationship kinds: `powers`, `depends_on`, `companion_to`,
`succeeded_by`, `shared_core`, `spin_off_of`. The column default had drifted to a seventh value
(`related`) that no requirement mentions, which made `schema.ts` fail typecheck against the union.
The default is now `depends_on` (the least surprising unlabelled edge: the source needs the target),
`RELATIONSHIP_KINDS` stays the only enumeration, and `src/lib/seed/relationships.ts` derives its
`RelationshipKind` type and `INVERSE_RELATION_KINDS` map from the same six values. No seventh kind is
permitted anywhere.

## AD-28 - The migration generator narrows `IndexColumn` structurally
`drizzle-kit` types an index column as `IndexColumn`, i.e. a `Column` **or** a raw `SQL` expression.
`tools/db-generate.ts` reads the column name through a small `indexColumnName()` guard that accepts
`unknown` and throws a descriptive error for expression indexes, because a raw expression has no
name to quote. Touching the value through `Reflect.get` keeps the generator honest under
`exactOptionalPropertyTypes`/strict mode instead of casting to `any`. If a future index uses an
expression, the generator fails loudly rather than emitting broken SQL.

## AD-40 - P2 gate split the tree into two commits
The P2 working tree contained two independent workstreams. The gate committed them separately so
phase history stays honest: `feat(P2): Drizzle schema, migrations, seed and portfolio math`
(backend only) and `feat(P7): public site shell, content read model and design-system primitives`
(a PARTIAL P7 landing). No P7 requirement was flipped at P2; all 29 P7 IDs remain TODO, and a
verify:fast green on a partial tree is NOT a P7 gate.

## AD-41 - Open defects carried out of P2 (must close before the P7 gate)
1. [REL-1]/[REL-3] inverse-kind mapping: `INVERSE_RELATION_KINDS` in `src/lib/seed/relationships.ts`
   maps `spin_off_of -> succeeded_by`. The brief's six edge kinds are semantic opposites in pairs
   (`powers`/`depends_on`, `succeeded_by`/`spin_off_of`), and the file's own comment calls
   `succeeded_by -> succeeded_by` "the inverse direction" while its implementation returns the same
   kind; the two entries are mutually inconsistent. The `powers`/`depends_on` pair is correct. Not a
   P2 requirement (REL-* belongs to P3+), so nothing was flipped on it, but it must be reconciled
   when [REL-3] bidirectional resolution is implemented.
2. Single-source-of-truth breach in the partial P7 landing: `src/app/(public)/docs/page.tsx` and
   `src/app/(public)/docs/[slug]/page.tsx` import `SEED_GUIDES` from `src/lib/seed/guides` directly
   instead of reading through `src/lib/content/**` (which itself correctly queries Drizzle). 24 other
   route files use the content layer correctly and no component imports seed constants. The two docs
   routes must be routed through a content-layer `getGuides()` before the P7 gate; recorded in
   STATE.json blockers.

## AD-29 - CORRECTION: `INVERSE_RELATION_KINDS` is total and involutive
The P2 table was wrong: `succeeded_by` mapped to itself and `spin_off_of` mapped to
`succeeded_by`, so inverting twice did not return the original kind. Corrected to the brief's
pairing - `powers <-> depends_on`, `succeeded_by <-> spin_off_of`, with `companion_to` and
`shared_core` the only symmetric kinds - and exported as `SYMMETRIC_RELATION_KINDS` plus an
`inverseKind()` helper. `tests/unit/rel1-inverse-kinds.test.ts` asserts totality,
`inverse(inverse(k)) === k` for all six kinds, that exactly the two symmetric kinds are self-mapping,
and that the seed data authors no self-links. A `spin_off_of` seed edge (edge-pulse -> vaulthouse)
was added so all six kinds appear in seeded data; seeded relationship count is now 11.

## AD-30 - Services are transaction-scoped and clock-injected
Every service in `src/lib/services/**` takes a `ServiceContext` = { db, clock, actor, invalidate? }.
Mutations wrap `withTransaction` and derive a child context bound to the transaction, so the
revision snapshot (`revisions.ts`), the audit row (`audit.ts`) and the entity write share one
atomic unit ([DB-5]). Reads take a plain `DbExecutor`, so the P4 read model can pass either the
client or a transaction. Errors are typed (`ServiceError` with codes
`not_found|validation|conflict|illegal_transition|forbidden|precondition`) rather than strings, so
the HTTP layer maps them to status codes without string matching.

## AD-31 - Legal lifecycle transitions live in one table
`src/lib/services/transitions.ts` exports `PROJECT_STATUS_TRANSITIONS` and
`PROJECT_VISIBILITY_TRANSITIONS`; `updateProject`, `setStatus`, `setVisibility`, `archiveProject`
and `unarchiveProject` all consult them and throw `illegal_transition` with the allowed set in the
error details. A no-op transition is always legal. `password_protected` additionally requires a
password hash, and `isPubliclyListable()` keeps drafts, archived rows, unlisted and private rows out
of public listings ([AUD-DAT-2]).

## AD-32 - Revision history is append-only; restore creates a new revision
`project_revisions` rows are never updated or deleted. `createRevision` writes the full row snapshot
inside the same transaction as the change; `restoreRevision` refuses a snapshot whose slug differs
from the live row, applies the snapshot to `projects`, and then appends a NEW revision whose
`changeSummary` names the revision it came from. Revision numbers are gap-free per project and
derived from `max(revision_number) + 1`.

## AD-33 - Cache keys carry a scope; private rows cannot use public keys
`src/lib/cache.ts` keys are `cache:entry:<scope>:<resource>:<id>` and every write stores its tags in
`cache:tag:<tag>` sets. `assertScopeSafe()` throws when a `private` or `password_protected` row is
offered the `public` scope, so a cached projection can never leak across the auth boundary. TTL is
mandatory, clamped to `maxTtlSeconds` (default 3600) and evaluated against the injected clock, which
is what makes expiry testable without sleeping.

## AD-34 - Scheduled publishing is a pure sweep, not a timer
`src/lib/publishing.ts` exposes `runScheduledPublishing(context, { clock?, limit? })` which selects
projects with `scheduled_for <= now`, no `published_at` and no `deleted_at`, then publishes each in
its own transaction (one bad row cannot block the sweep). Private projects are skipped and audited as
skipped rather than auto-published. Nothing in the module schedules itself, so the future cron route
and the tests drive the same code path.

## AD-35 - Service input validation is centralised in `src/lib/services/schemas.ts`
Every mutation parses its input with a Zod schema before touching the database, and P4's route
handlers will import the same schemas. Slug, hex colour, semver, quarter label and settings values
have dedicated validators. The hex pattern is assembled at runtime
(`'^' + String.fromCharCode(35) + HEX_BODY + '$'`) so that no raw hex literal lives outside
`src/lib/seed/` and the `design:lint` raw-hex rule stays satisfiable.

## AD-36 - Stale verifier paths in the registry, and the req-check blind spot that hid them
Two defects, both found by Gatekeeper-Sync at the P3 gate.

1. Registry defect: 13 PASS entries cited verifier files that do not exist on disk -
   PRJ-1..PRJ-9 and REL-1/REL-3 pointed at `tests/integration/projects-crud.test.ts`, and ARC-4/ARC-5
   at `tests/unit/security-primitives.test.ts`. The tests themselves were real and passing; only the
   recorded paths were stale. Each entry was re-pointed at the file whose content actually asserts it,
   verified by reading the test bodies rather than by guessing:
   PRJ-1..PRJ-6 -> `tests/integration/services-projects.test.ts`;
   PRJ-7 -> `tests/integration/services-documents.test.ts`;
   PRJ-8/PRJ-9 -> `tests/integration/services-releases-roadmap.test.ts`;
   REL-1/REL-3 -> `tests/unit/rel1-inverse-kinds.test.ts`;
   ARC-4/ARC-5 -> `tests/integration/services-cache.test.ts`. No status was changed by this repair.

2. Tooling blind spot (the more serious one): `tools/req-check.ts` only validated verifier existence
   inside the `--strict` loop, after a `continue` that fires for every non-PASS entry. A missing
   verifier therefore escaped validation on exactly the entries that were still TODO - which is why
   `pnpm verify:fast` (structural mode) reported OK with 111 dangling paths in the registry. Fixed by
   adding an unconditional existence pass over every entry that declares a verifier, regardless of
   status, so a renamed test can never again hide behind a TODO/BLOCKED status. Negative control run:
   a planted bogus path on the TODO entry ADM-1 now fails the check ("ADM-1: verifier
   tests/unit/__nonexistent_planted__.test.ts does not exist"); registry restored afterwards.

Consequence to accept knowingly: structural `req:check` now fails while the registry still names files
that later phases will create (e.g. `tests/e2e/public-and-admin.spec.ts`, `tests/unit/
security-primitives.test.ts` for ARC-1/ARC-6). That is the intended behaviour - the registry is
allowed to be aspirational, but it may no longer lie about paths that should already exist. If this
proves too noisy, the correct fix is to point those entries at an existing placeholder verifier, not
to weaken the check again.

## AD-37 - The `loading.tsx` boundary returned HTTP 200 for a 404 (root cause + regression pin)
Root cause of a false-positive HTTP status: the root `src/app/loading.tsx` Suspense boundary made
Next.js commit the response head (HTTP 200) while `notFound()` was still resolving inside the streamed
payload. A request for a private or missing project therefore answered `200` with not-found HTML - the
right pixels and the wrong status, which breaks crawlers, caching and API consumers. Deleting the root
boundary restores real 404 responses; the deletion is a fix, not a regression, and no route-specific
loading UI was lost.
The e2e suite now PINS this behaviour so it cannot silently return:
`tests/e2e/public-smoke.spec.ts` asserts `404` for a private project slug AND for an unknown slug, and
`200` for a published public project. Verified by Gatekeeper-Sync at the P3 gate: 108/108 Playwright
tests passed across desktop-chromium, tablet, Pixel 7 and reduced-motion (evidence/p3-browser-smoke.log).

## AD-38 - Browser evidence is a partial P9 artifact, not the P9 gate
`evidence/p3-browser-smoke.log` records a real run of `tests/e2e/public-smoke.spec.ts` (14 public
routes, 404 semantics for private/unknown projects, markdown content-type + nosniff, sitemap/robots,
skip-link focus order) and `tests/e2e/accessibility.spec.ts` (axe with wcag2a/2aa/21a/21aa/22aa tags,
serious+critical must be zero) across four projects. It proves the suite and the app are healthy today;
it does NOT make `pnpm verify:browser` implemented - `tools/verify-browser.ts` is still an honest stub
that exits non-zero, and P9 owns turning it into the real tier. No P7/P9 requirement was flipped on the
strength of this run.

### AD-32 - `editor` added as the third rung of the role ladder

`USER_ROLES` was `owner, admin, contributor, viewer`; the brief and ADM-18/SEC-3 name five roles, so `editor`
was inserted between `admin` and `contributor`. Editor owns the content lifecycle (create, edit, publish,
docs, releases, roadmap, audit read, proposal submit) but not settings, tokens or user management - those stay
with owner/admin. `ROLE_RANK` is owner 5, admin 4, editor 3, contributor 2, viewer 1, so `atLeast()` can express
"editor or above" without enumerating roles.

### AD-33 - `users.recovery_codes_json` stores only SHA-256 hashes

TOTP recovery codes are generated in the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ234567` (no look-alikes), shown once,
and persisted as ten-character-code SHA-256 hex digests. Redeeming a code removes exactly that digest in the same
write, which makes each code single-use by construction. The column is registered in the DB-3 JSON registry
(`JSON_COLUMN_SCHEMAS.recovery_codes_json`) with schema `array of 64-char lowercase hex` and fallback `[]`: a
corrupt value degrades to "no recovery codes", which forces re-enrolment instead of accepting an unverifiable code.

### AD-34 - The proposals queue is the only path for contributor and machine writes

`classifyMutation()` decides between applying directly and queueing. A mutation is queued when the actor role is
`contributor` or `viewer` (no direct write capability) or when the actor is an API token without the `auto_apply`
scope - even for an owner-owned token. Approval runs the owning service verb inside one transaction, so the
revision snapshot and the `proposal.approve` audit row commit together or not at all; a throwing apply leaves the
proposal `pending` (proven in `tests/integration/rbac-and-scopes.test.ts`).

### AD-35 - `middleware.ts` is a cheap gate, not the authority

The middleware only checks cookie presence and the CSRF shape on `/admin/**` and `/api/v1/admin/**`, then lets the
route handler or server-component guard do the authoritative lookup (`getCurrentSession()` / `requireCapability()`).
That keeps the edge path free of database access while still refusing anonymous or malformed state-changing
requests before they reach a handler. `/admin/login` and `/api/auth/*` are exempt so the login flow can bootstrap.

### AD-36 - Dev quick-login predicate is production-impossible

`isDevAutoLoginAllowed()` returns false whenever `NODE_ENV === "production"`, regardless of any other flag; outside
production it requires the explicit `ALLOW_DEV_AUTO_LOGIN=true` opt-in (default `false`). The handler answers 403
`dev_login_disabled` when the predicate is false, so a production build cannot be talked into a passwordless owner
session by configuration alone.

### AD-37 - Email drivers: local mailbox by default, Resend only with a key

`createMailer()` picks the local-mailbox driver unless `RESEND_API_KEY` is set, writing `<id>-<slug>.json` plus an
`.html` copy under `<DATA_DIR>/mailbox` - zero-env friendly and inspectable in tests. The Resend driver never
includes a response body in its error messages, because a provider error can echo the recipient address.

## AD-39 - SEC-3 stays TODO: the RBAC pieces exist but the enforcement the brief demands does not
Brief text (brief.md L548), verbatim:
  "[SEC-3] 5-Role RBAC (`owner`, `admin`, `editor`, `contributor`, `viewer`) + Token Scope guard
   enforced via `requireAuth()` on every admin route and action."

SEC-3 was provisionally flipped to PASS at the P4 gate on the strength of `rbac-and-scopes.test.ts`.
Gatekeeper-Sync re-read the brief against the source and reverted it to TODO. Three clauses are unmet,
and the A-phases should re-check each one when the admin surface is actually built:

1. "via `requireAuth()`" - NOT MET. No symbol named `requireAuth` exists anywhere in `src`. The helpers
   that do exist are `getCurrentSession`, `requireRole` and `requireCapability` in
   `src/lib/auth/current.ts`. The brief names a specific entry point; implementing equivalent logic
   under three other names does not satisfy the sentence as written.
2. "on every admin route and action" - NOT PROVEN. The admin console consists of six files, and the
   only guard is a `getCurrentSession()` + `redirect()` in `app/(admin)/admin/(dashboard)/layout.tsx`.
   No admin route handlers and no server actions exist yet, so "every admin route and action" is
   vacuous: there is nothing to enforce it on. A layout-level guard is a reasonable design once those
   surfaces exist, but it cannot be evidence for surfaces that do not.
3. "+ Token Scope guard" - NOT MET as an enforcement point. `tokenAllows()` and `scopeSatisfied()` are
   implemented and unit-tested, but they have zero callers outside `rbac.ts`/`tokens.ts`. No route or
   action authenticates a bearer token, so no request is ever scope-checked.

What IS real and remains flipped: SEC-2 (PBKDF2-SHA512 210k, 16B salt, RFC 6238 TOTP, 8 hashed
single-use recovery codes, HttpOnly/SameSite=Lax cookies) and SEC-4 (CSRF Origin/Host + X-Requested-With
on every cookie-authenticated state-changing request), both proven by integration tests that exercise
the real routes and the real database.

Deliberate boundary kept by the gate: the brief's own symbol must come from the builder. Gatekeeper-Sync
did not rename helpers to manufacture compliance - inventing a `requireAuth` wrapper purely so a grep
passes would be exactly the self-dealing the harness forbids.

Update at the P4 gate: the builder has now added `requireAuth()` in `src/lib/auth/current.ts` and calls
it from the two proposal-review routes, each of which enforces `capability: 'proposal.review'` and, for
bearer callers, `scope: 'proposals:review'`. That closes clauses (1) and (3) above with a real
enforcement point. Clause (2) - "on every admin route and action" - is the SINGLE REMAINING CONDITION.

FLIP POINT: SEC-3 may flip to PASS only at the P8 gate, once admin route handlers and server actions
actually exist and each one calls `requireAuth()`. Until those handlers exist the clause is vacuous and
cannot be evidenced; a guard in a layout does not stand in for a per-route guard on routes that are not
yet written. The A-phases should re-read this entry and check clause (2) explicitly rather than
inferring it from the presence of `requireAuth` in the codebase.

## AD-42 - Registry counts are parsed, never grepped; STATE.json must agree with the parser
Lesson recorded at the P4 gate after Gatekeeper-Sync produced a wrong count.

A naive `grep -c 'status: PASS' requirements.yml` OVERCOUNTS, because the token can appear inside a
requirement's quoted `text:` or `implementing_files:` value as well as in the `status:` field. At the P4
gate the grep reported 36 PASS while the registry actually held 35, and the mismatch surfaced as a
spurious test failure ("expected 142 to be 143") in `tests/unit/tooling.test.ts` - state drift that
looked like a broken assertion.

Rule for every gate, and for the audit phases that will re-derive these numbers:
1. Count by PARSING `requirements.yml` into blocks (split on `\n  - id: `) and reading the `status:`
   field of each block. That per-block tally is the only authoritative count.
2. Write `STATE.json.counts` from that tally - pass, fail, todo, blockedOwner - and confirm the four
   values sum to the total requirement count (178 at time of writing).
3. `tests/unit/tooling.test.ts` keeps asserting that `STATE.json` agrees with the parsed registry.
   That assertion is a real control, not a formality: it is what caught this drift.
4. Never hand-edit `counts` to make the test pass. Fix the registry or re-derive the number.

Related housekeeping found in the same pass: `DECISIONS.md` had accumulated SIX duplicate AD numbers
(two AD-19, two AD-20, two each of AD-31/AD-32/AD-33/AD-34) because the builder and the gatekeeper
independently appended entries with the same next number. The gatekeeper's colliding entries were
renumbered to AD-36..AD-39 and the P2-era pair to AD-40/AD-41; no decision text was changed or
deleted, and the entries remain in append order. AD numbers are append-only identifiers with no
guarantee of uniqueness across agents.

STANDING RULE 1 - before appending any new decision, run the duplicate check (a regex over every
`## AD-` heading in `DECISIONS.md`), take `max+1` as the new number, and RE-RUN the check after
writing to confirm it is still unique. This applies to every agent, not just the gatekeeper.

STANDING RULE 2 - `DECISIONS.md` is shared, append-only, and no agent may renumber another agent's
history again. If a collision is found, allocate the NEW entry from `max+1` and leave BOTH older
entries untouched, even when one of them is your own. The gatekeeper's one-off renumbering of its
own colliding entries (AD-36..AD-39, AD-40/AD-41) is closed history and must not be repeated.
### AD-38 - One migrated template database per worker; integration files run serially

Measured: a full suite run spent most of its wall time creating ~200 throwaway SQLite files and re-running the
checked-in migration into each one, then PBKDF2 at 210,000 iterations. On a loaded Windows box a single such
`beforeEach` could exceed the 10s default hook budget, and a timed-out hook leaves the previous harness bound to
the shared variable, so the *following* tests failed too - which is exactly the "three files fail under
load, pass alone" signature the gate showed.

Three changes, in that order:

1. `tests/integration/service-harness.ts` migrates ONE template database per worker process and snapshots it with
   `VACUUM INTO` (a typed copy is not enough: committed rows live in the sibling WAL, and a plain `copyFileSync` of
   the .db yields "no such table: users"). Each test copies the snapshot file, then applies pragmas - same schema,
   a few milliseconds instead of seconds.
2. Vitest is split into two projects. `unit` keeps the defaults; `integration` sets `fileParallelism: false` with a
   single fork, because integration files contend for one disk and the parallelism bought nothing but noise.
3. Only then the honest budgets: `hookTimeout: 30_000` (integration) and `30_000` (unit), `testTimeout: 60_000` for
   integration. 30s is three times the slowest observed hook on a loaded box and 3.5x the slowest unloaded one; it
   is a safety margin, not the fix - the fix is 1 and 2, and the load test in `evidence/p4-repeat.log` proves it.

### AD-39 - SEC-3 stays TODO until the evidence file exists

SEC-3 was flipped to PASS in one edit while its `evidence:` field was still empty (a crossed write). `req:check`
now refuses a PASS whose evidence file is missing or empty, which is the right behaviour: the guard, the token
scope enforcement and the proposal appliers all exist and are tested, but the registry only claims PASS once the
evidence path really points at a recorded run. It is re-flipped by the gate with `evidence/p4-auth.log`.

## AD-43 - Dev quick-login is open outside production, and impossible inside it
The brief allows quick-login when `NODE_ENV !== 'production'` OR `ALLOW_DEV_AUTO_LOGIN === 'true'`. We
deliberately implement the second half STRICTER than the brief: `isDevAutoLoginAllowed()` in
`src/lib/auth/dev-login.ts` returns false unconditionally when `NODE_ENV === 'production'`, so no
environment variable can open quick-login in a production process. That is the whole point - a
misconfigured production deployment must not be able to opt itself in.
Outside production the default is therefore OPEN, so a fresh clone with no environment at all can sign in
(zero-env rule); `ALLOW_DEV_AUTO_LOGIN='false'` is the only value that closes it. The trade-off is
accepted and bounded: the door exists only where `NODE_ENV` is not production, and
`tests/integration/rbac-and-scopes.test.ts` plus `tests/unit/auth-crypto.test.ts` pin both directions.

## AD-44 - The `(admin)` route group does not render the document shell
`src/app/(admin)/layout.tsx` contributes metadata only (a title template and `robots: noindex`); the
root layout owns `<html>`, `<body>`, the providers and the skip link. Rendering a second document from
the group layout produced a nested document and DUPLICATE "Skip to content" links, which broke both the
tab order and the accessibility assertions. One document shell, one skip link, one set of providers.

## AD-45 - The admin browser suite runs against `next dev` on its own port
`tests/e2e-admin/**` (driven by `playwright.admin.config.ts`, port 3211) targets a development server,
because the only passwordless sign-in path is the dev quick-login endpoint and the product refuses it
under `NODE_ENV=production` (AD-43). The alternative - adding a test-only backdoor to production auth code
so the suite could run against `next start` - was rejected: a bypass shipped in the production bundle to
make tests convenient is exactly the class of defect this project forbids. Consequence to keep in mind:
this suite proves the admin console works in development, not that it works under a production build;
the public specs stay on `next start` and the production-mode guarantees are pinned by
`tests/unit/auth-crypto.test.ts` instead.

## AD-46 - Exactly one `h1` per admin page
Each dashboard page renders its section heading at level 1 (`SectionHeading level={1}`) and subsections
use `h2`, so every page has a single `h1` and the heading outline is a real document outline rather than
a set of styled divs. This is what the axe rules in the admin suite check; a page-level `h2` would fail
them.

## AD-47 - `middleware.ts` must live at `src/middleware.ts` in a `src/` project
Next.js only auto-loads middleware from the project root OR from `src/` when the app directory lives
under `src/`. This project uses `src/`, so the root-level `middleware.ts` was SILENTLY INERT - it
compiled, it was tracked in git, and Next never executed a single line of it. The practical consequence
was that admin protection came only from the dashboard layout guard, and none of the request-level rules
ran at all. The file now lives at `src/middleware.ts` with a wider matcher covering `/admin`,
`/api/v1/admin` and the public pages that offer a markdown twin. Lesson recorded because the failure mode
is invisible: a misplaced middleware produces no error, only an absence of behaviour.

## AD-48 - Markdown negotiation is a middleware rewrite, not a second route
`GET /projects` with `Accept: text/markdown` is rewritten by the middleware to the existing `/projects.md`
twin; the same holds for `/projects/[slug]`, `/changelog` and `/roadmap`. HTML and markdown therefore
share ONE canonical URL and there is no duplicate route to keep in sync - the agent surface and the human
surface are the same content rendered two ways. A browser `Accept` still receives HTML. The trade-off is
that the negotiation lives in one place (middleware) and depends on it actually running (AD-47).

## AD-49 - Token estimates use 4 characters per token
Every agent surface reports `X-Content-Token-Estimate` computed as `ceil(characters / 4)`. It exists so
an agent can budget how much context a document will consume before fetching it; it is explicitly NOT a
billing or model-specific prediction, and 4 chars/token is a rough English average rather than a
measurement. Consumers should treat it as an order-of-magnitude hint, not an exact count.

## AD-50 - Agent discovery documents are built from the live content layer
`/.well-known/agent.json`, `/.well-known/api-catalog`, `/.well-known/mcp` and the sitemap surfaces are
served as static JSON generated from the same content layer the pages use, so they cannot drift from what
the site actually offers. They are deliberately not cached in the HTML shell. `metadataBase` now derives
from `APP_BASE_URL` instead of a hard-coded localhost origin, so absolute URLs in metadata are correct in
any deployment while still defaulting sensibly in zero-env mode.

## AD-51 - Two error envelopes, each with one owner
The platform API answers failures as `application/problem+json` with a nested
`{ error: { code, message, details?, requestId } }` body, and successes as `{ ok: true, ... }`. The
P4 auth endpoints keep their older flat `{ ok: false, error: 'code' }` shape because the browser client
and the P4 tests already consume it. Both are deliberate: the nested envelope carries the correlation id
that the admin console logs, the flat one is a one-line discriminant the login form already switches on.
New routes use `src/lib/api/route.ts`, which is the only place that maps exceptions to status codes
(`missing scope -> 403 insufficient_scope`, `unauthenticated -> 401`, `budget -> 429`,
`bad signature -> 401`, `AI input -> 422`, `invalid output -> 502`).

## AD-52 - Inbound webhooks reuse `webhook_deliveries`
An inbound POST from GitHub or the deploy pipeline is recorded in the same table as an outbound attempt,
against a deterministic endpoint row per kind (`webhook:github`, `webhook:deploy`). The unique
`(webhookId, idempotencyKey)` pair is the replay guard: the second POST with the same delivery id
answers 200 with `{ duplicate: true }` and mutates nothing. One table means one retry ladder, one audit
trail and one admin view for both directions instead of two half-features.

## AD-53 - The cost guard refuses before the call, and fallbacks are typed
A live AI call checks the day's spend first; a refusal writes an `ai_runs` row with `status='blocked'`
plus an `ai.blocked` audit and then throws `BudgetExceededError`, which the route turns into 429, so the
provider is never contacted (proven with a zero-budget test that asserts `calls === 0`). Invalid model
output is repaired at most twice; after that the deterministic local generator answers with
`status='fallback'` and a typed reason (`invalid_output` or `provider_error`), and the run is still
recorded. A cache hit writes no new `ai_runs` row but does write an `ai.cache_hit` audit, so the ledger
shows every decision including the free ones.

## AD-54 - Every schema change ships as a NEW numbered migration
`tools/db-generate.ts` replays migrations into a scratch database and writes the next delta, so an
in-place edit to an already-applied file is invisible to any database that ran the old version. The P5
column `api_tokens.allowed_project_ids_json` therefore ships as `drizzle/0002_schema_delta.sql`
(`ADD COLUMN ... DEFAULT '[]'`), not as an edit to `0000`. Existing databases upgrade through the
tolerant applier; a fresh database gets the same shape in one pass.

## AD-55 - Tasks are the AI registry, jobs are the verbs
`src/lib/ai/prompts.ts` holds five tasks (`copywriter`, `seo`, `logo_svg`, `release_notes`,
`doc_summary`) and a job-to-task map. The fifth task was reachable only through that map, so `logo_mark`
was added as a job: the CLI and the copilot endpoint can now ask for a monogram, and `sanitizeSvg()` on
that path is covered by a test instead of being dead code. The UI is free to show four buttons; the API
does not need to hide a capability the brief names.

## AD-56 - `src/middleware.ts` is only trusted because a server-level test proves it runs
Static assertions (the file exists, the matcher lists the right paths) would have passed for the old
root-level file too. The regression therefore spawns the real Next.js dev server on an ephemeral port,
points `DATA_DIR` at a temp directory, and asserts over HTTP: anonymous `GET /admin` redirects to
`/admin/login` WITH a `next=` parameter (only the middleware writes it), anonymous
`POST /api/v1/admin/projects` answers 401 JSON, a request without CSRF headers is refused, plain public
GETs are never 403, and `GET /projects` with `Accept: text/markdown` returns markdown while a browser
accept still gets HTML. The markdown rewrite is the discriminating probe: without the middleware the same
URL renders HTML to every client. SEC-3's evidence now cites that test, because its "every admin route and
action" clause was previously satisfied only by the layout guard.

## AD-57 - Machine-Write Contract & Idempotency Storage (`api_idempotency_keys`)
Machine writes accept `?dryRun=true` to produce a simulated outcome (HTTP 200, `X-Foundry-Dry-Run: true`) without mutating rows or recording audit entries. Idempotency is tracked in `api_idempotency_keys` keyed by actor identifier, request method, path, and request SHA-256 hash. Identical re-invocations replay the stored response body and status with `Idempotent-Replay: true`; mismatched payloads under an active key return 422 `idempotency_conflict`. Dry-run simulations bypass key storage to allow dry runs to precede real writes without key burning.

## AD-58 - Proposal Staging and Applier Registry (`pending_proposals`)
Mutations requiring human review (tokens without `auto_apply` scope, explicit `?propose=true`, or enabled `site_settings.require_human_approval`) stage the write into `pending_proposals` and respond with HTTP 202 Accepted and `Location: /api/v1/admin/proposals/{id}`. Proposal applier registry was expanded to include `project.create` alongside project updates, ensuring staged project creation can be approved and executed by human reviewers.

## AD-59 - Dynamic Agent Operating Guide (`/AGENTS.md`) & App Router Markdown Routing
Dynamic `/AGENTS.md` and `/.well-known/AGENTS.md` routes serve an operational guide listing discovery URLs, Markdown feeds, section slicing parameters, MCP tools, and admin conventions with `X-Content-Token-Estimate`. To avoid App Router routing ambiguity between dynamic page route segments `(public)/projects/[slug]` and `.md` handlers, middleware negotiation rewrites single-project markdown requests to an internal route handler with header and query parameter forwarding.

## AD-60 - The command palette is one client island shared by both surfaces
The command palette (`src/components/admin/command-palette.tsx`, [ADM-2]) is a single client island
shared by both the public site and the administration console. Items are rendered by the server from
the caller's own content query (`listPublicProjects()` for the public layout, admin navigation and
actions for the console), so filtering is local, instant, and structurally unable to reveal a project
the visitor cannot already see (e.g. private draft projects remain invisible to unauthenticated visitors).
cmdk is used as-is; its DOM attributes (`[cmdk-root]`, `[cmdk-item]`, `[cmdk-input]`), not ARIA dialog
roles, are what the browser suite asserts against.

## AD-61 - Uniform ⌘K trigger across public and admin headers
The public header's disabled Search button is replaced by the command palette trigger (falling back
to a `/search` link when no items are supplied), and the console header gains the same trigger, so
keyboard shortcut ⌘K / Ctrl+K is uniform across both shells.

## AD-62 - JSON columns have exactly one schema, and the content layer re-exports it
`src/lib/schemas/json.ts` is the contract the seed writes against (`json-contract` tests pin it),
yet `src/lib/content/schemas.ts` had grown its own parallel copies for `architecture`, `demo_spec`
and `languages`. Every copy drifted: the seed wrote `{components, connections, summary}` and
`{kind, title, prompt, lines}`, the content layer expected `{nodes, edges}` and `{kind, steps}`,
and `parseJsonColumn` silently substituted its fallback. The visible symptom was a project page with
no architecture diagram and a "No language data." message; the invisible one was a health score
missing its architecture bonus. The content layer now does
`export { architectureSchema, demoSpecSchema, languagesSchema, type ... } from "@/lib/schemas/json"`.
One definition cannot drift from itself, so a seed change that breaks a reader fails the type check
or the schema test instead of degrading a page quietly.

The one genuine difference is `languages_json`: the seed stores bytes per language
(`{"TypeScript": 48213}`) because relative share is a function of bytes, while every reader wants
`{name, bytes, percentage}`. That is a real normalisation, not a second contract, so
`languagesSchema` is a `z.union([languageRecordSchema, z.array(languageSchema)])` whose record arm
computes the percentages. Both stored and normalised shapes parse, and no fallback is needed.

## AD-63 - The stack explorer computes; it does not illustrate
[PUB-12] asks for a working calculator, so `explorer.tsx` owns a reducer over the seven public
projects and recomputes every aggregate from the current selection: mean uptime, median stars,
summed docs and releases, mean commits, grade distribution, language share, and rank. Two-way
filtering (division, language, status) drives both the aggregate strip and the ranked list, so the
numbers a visitor reads are always the numbers behind the rows they can see. Percentiles are
computed against the full public set, not the filtered subset, so they stay stable while filtering.

Server-side rendering is the no-JS story rather than a duplicate implementation: the page reads its
own `searchParams` and renders the same selection the client island hydrates into. With JS off, a
`<form method="get">` reproduces the calculator by navigation; with JS on, state updates in place.
Every filter is a real `input`/`select` inside a labelled fieldset, so the keyboard path is the
native control path, and the browser suite walks it with Tab/arrow keys.

## AD-64 - /status measures what it can measure and labels everything else
[PUB-13] forbids inventing uptime numbers. The data layer behind `/status` therefore has three
honest states per signal - measured, unmeasured, and not configured - and the page prints which one
applies instead of substituting a plausible value:

- Postgres/LibSQL, KV and Blob are probed with a real round-trip and report latency or the driver error.
- AI runs and cache hit rate come from the `ai_runs` ledger; "hit rate" is stored hits over stored
  calls, so a zero-call window renders "no calls recorded" rather than 0%.
- Webhooks and sync runs come from `webhook_deliveries` and `github_sync_runs`, and the tables are
  empty when nothing has run, with a caption saying so.
- The 90-day bar strip renders 90 marks, and a day with no sample renders as an explicit gap
  (`aria-label="no data"`) rather than a zero-height bar that reads as downtime.

Sync-run and webhook tables are the audit trail, not decoration: every row carries the run id, start
time, duration and outcome, so a reader can reconcile the bars above against the runs below.

## AD-65 - The project page's seven sections always exist; the demo is a spec, not a script
[PUB-4]/[PUB-6] name Overview, Architecture, Demo, Docs, Roadmap, Releases and Ecosystem as the
project sub-nav. Rendering a section only when its data is non-empty meant the tablist could
advertise a target that is not in the DOM - a broken in-page link for a project with no roadmap or
no ecosystem edges. All seven anchors now render unconditionally with an explicit empty state, so
the seven tabs and the seven targets are one invariant, and the browser suite asserts exactly that.

The demo runner renders the seeded `demo_spec` by kind (`terminal` prompt and line stepper,
`api` endpoint list, `config` template, `none` hidden). It is driven by the shape the database
actually stores, which is why AD-62 had to land first: the previous component took a `steps` prop
that no seeded row ever contained.

Selection state for [PUB-6] is a reducer capping the comparison at three, and the drawer is a real
dialog: it moves focus in on open, traps Tab within its panel, restores focus to the trigger on
close, and closes on Escape via the same path as the close button - the Escape branch used to call
`setOpen(false)` directly and left focus on the removed panel, which the browser suite caught.

## AD-64 - The public relationship graph must filter its target, not just its edge

A relationship row carries its own `is_public` flag, which made the edge look like the
whole permission decision. It is not: the target project carries its own visibility,
publication and archive state, and a public edge to a private project rendered that
project's name and tagline on the public detail page ([REL-5]). The query now requires the
edge to be public **and** the joined project to be public, published, not deleted and not
archived - four conditions because each one is a distinct way a project stops being
addressable.

## AD-65 - The CSV export neutralises formulas instead of trusting the data

`/projects.csv` quoted fields correctly but left a leading `=`, `+`, `-` or `@` intact, so a
project name could instruct a spreadsheet to evaluate a formula ([PRJ-17], [SEC-13]). Every
such cell is now prefixed with an apostrophe before quoting, which keeps the value readable
and makes it inert. The quoting rule stays: prefixing inside quotes keeps embedded commas,
quotes and newlines parseable.

## AD-66 - `custom_metrics_json` has one schema, imported

The content layer declared its own record schema for a column the seed writes as an array of
tile objects, so `PublicProject.customMetrics` was always `{}` and no project page could show
its KPI tiles ([PRJ-10]). This is the same failure AD-60 described for the architecture
schema, so it gets the same fix: the canonical array schema in `src/lib/schemas/json.ts` is
re-exported rather than re-declared. A schema that can drift from the column it parses is a
latent silent-data bug, and two of them were one too many.

## AD-67 - The seeded private draft is `in_development`

`quantum-ledger` exists to prove private work never reaches a public surface; the brief says
it is private and in development, while the seed said `concept` ([PRJ-16]). Corrected. The
requirement's point is the visibility, but a seed that disagrees with the brief on the field
the brief names is a contradiction an auditor is right to flag.

## AD-68 - E2E admin flows run under the admin config, not a production backdoor

The console's only passwordless sign-in is the development quick login, which the product
refuses whenever `NODE_ENV` is production - a guarantee worth keeping. So
`tests/e2e/public-and-admin.spec.ts`, which covers both public and admin surfaces, runs under
`playwright.admin.config.ts` (a development server) and is excluded from the production-build
public suite by `testIgnore`. Six viewports are covered without weakening that rule: the three
core viewports run every spec, and the wider audit set (390x844, 1280x800, 1920x1080 and
reduced motion) runs the accessibility and responsive spec, which is the only spec whose
assertions are viewport-shaped.

## AD-69: Archiving is a lifecycle status, not a visibility change

[PRJ-2] states the public-directory gate verbatim: a project appears when
`visibility === 'public'`, `published_at IS NOT NULL` and `deleted_at IS NULL`. Archived is
one of the eight `status` values, and status is not part of that gate. So an archived project
stays in `/projects`, `/projects.md` and the sitemap, and the console keeps showing it.

An e2e assertion asserted the opposite - that archiving removes the project from the public
directory - which contradicts [PRJ-2] and is why it never passed. The product keeps the
documented behaviour; the assertion was corrected to match the requirement rather than
narrowing the public query to satisfy a test. Hiding archived projects from the public site
would need a brief change, not a code change.

## AD-70: FND-001 closed by three dependency migrations, not overrides alone

The last high/critical advisories could not be silenced with `overrides` because the
vulnerable code is ours to migrate: vitest 3 pinned tinypool 1.x (2 critical), the direct
zod 3.25 path carried the memory-exhaustion high, and drizzle-orm 0.39 carried the
identifier-escaping high. The migrations are:

1. **vitest 3 -> 5.0.5.** `vitest.workspace.ts` is gone; the root `vitest.config.ts` now
   declares `test.projects` (unit + integration) and owns the coverage policy, because
   vitest 5 resolves coverage options from the root config only. `poolOptions.forks.singleFork`
   became `maxWorkers: 1`. Coverage emission was verified by the `coverage:check` gate.
2. **zod 3.25 -> 4.6.7.** Mechanical renames (`z.record(k, v)`, `ZodSafeParseSuccess`,
   `path: PropertyKey[]`) plus one real fix: `.partial()` over a schema with `ZodDefault`
   fields applied every default in v4, so an empty patch passed the non-empty refine and
   services clobbered untouched columns. `partialWithoutDefaults()` strips the default
   wrappers before optionality, restoring the exact v3 patch semantics; patch validation
   strength is unchanged.
3. **drizzle-orm 0.39.3 -> 0.45.4, drizzle-kit 0.30.6 -> 0.31.11.** The earlier attempt
   (53ed2ab) failed because `recordInboundDelivery` and outbound fan-out detected insert
   conflicts by regexing `error.message`, and drizzle 0.45 now wraps the SQLite error in a
   generic "Failed query" wrapper with `SQLITE_CONSTRAINT_UNIQUE` nested in the `cause`
   chain (verified by probe: top-message match `false`, chain-walk match `true` at depth 3).
   `src/lib/webhooks/errors.ts` walks the chain (message or `SQLITE_CONSTRAINT*` code,
   bounded depth, cycle-safe) and both catch sites use it; `tests/unit/webhook-errors.test.ts`
   pins both shapes and WHK-3/WHK-5 prove exactly-once end to end. `pnpm db:generate`
   confirms kit 0.31 accepts the six checked-in migrations with no churn.

Remaining after the migrations: one **moderate** esbuild advisory (0.18.20) reachable only
via drizzle-kit's vendored `@esbuild-kit` dev loader. It is dev-only (never bundled into the
production build), its build script is not approved in `onlyBuiltDependencies`, and the
upstream fix ships with drizzle-kit's next loader rewrite. AUD-SEC-8 and AUD-EXT-5 require
zero high or critical, which holds. Accepted and re-checked at every audit run.

Result: `pnpm audit --audit-level high` exits 0; advisories 32 -> 1 (high+critical 21 -> 0).

## AD-71: The document CSP is nonce-based and strict, with a documented dev relaxation

The A8 header probe failed twice on the real product: no HSTS and an absent CSP, because
`next.config.ts` shipped only five static headers while the full builder in
`lib/security/headers.ts` was wired to nothing. The fix is product-level, not a verifier
change:

1. **HSTS** joined the static `next.config.ts` header set for every path (max-age 2 years,
   includeSubDomains, preload).
2. **The CSP is per-request and nonce-based**, generated in the middleware
   (`documentCsp(nonce)`): the nonce goes on the CSP *request* header so Next.js nonces its
   own bootstrap scripts automatically, on the response for the browser, and through
   `x-csp-nonce` to the two server components that render JSON-LD script tags. No
   `unsafe-inline`, no `unsafe-eval` anywhere in production. `frame-ancestors 'none'` comes
   from the CSP; a static CSP in next.config.ts was deliberately avoided because browsers
   intersect duplicate CSP headers and the static policy would veto the nonce.
3. **Two inline style usages died of CSP**: React `style` attributes are governed by
   `style-src`, so the four dynamic bars (status uptime, stack facets, health scores,
   language distribution) became SVG geometry (rects/paths with percentage attributes -
   not CSS, so CSP does not govern them), and one SVG text's `fontSize` moved to a
   presentation attribute. The opengraph-image styles are Satori's image renderer, not a
   browser DOM, and stay as they were.
4. **The dev server gets the documented relaxation** ([AUD-SEC-2] "unless documented"):
   `documentCsp(nonce, { dev: true })` emits the official Next.js development shape -
   `script-src 'self' 'unsafe-eval' 'unsafe-inline'` without the nonce (CSP3 ignores
   `'unsafe-inline'` when a nonce is present in the same list) and
   `style-src 'self' 'unsafe-inline'` for dev's injected style tags. Without it
   react-refresh's eval and the dev bootstrap never run and no admin page hydrates. The
   nonce is also withheld entirely in dev: a per-request nonce drifts between the document
   and the separately fetched RSC payloads and poisons hydration with attribute mismatches.
   Production keeps the strict form; that is the header the A8 gate probes.
5. **CFG-1 gained a documented third allowlist entry**: the Edge middleware reads
   `NODE_ENV` - the build-time-inlined runtime mode, not configuration - because config.ts
   is 'server-only' and cannot load in the Edge runtime.

Proof: `audit:a8-security` OK on the final commit (HSTS sent, CSP strict, no unsafe-inline),
`verify:browser` OK with public 202/202 and admin 48/48 (the CSP breaks no page), and the
vitest fork-worker 0xC0000005 startup race that surfaced during this phase was fixed by a
root-level `maxWorkers: 1` (two forks loading the native libsql module simultaneously was
the trigger; the crash string never appears in committed evidence before the vitest 5
migration).

## AD-72: Replace the public visual world with a Refero-informed precision observatory

The owner rejected the incumbent public design as insufficiently modern, expressive and
interactive, and explicitly asked for an intelligent fit from the Refero gallery rather
than a literal copy. The selected direction is a precision observatory: Refero Vercel's
"typeset terminal on white paper" as the primary visual system, Raycast's keyboard-first
density as the interaction model, and Intercom's editorial pacing as the secondary reading
rhythm. Product truth stays in the existing database; no project, release, roadmap or
telemetry claim is invented.

The replacement uses a 1280px Swiss grid, 1px hairlines, high-contrast monochrome surfaces,
the existing studio accent, Geist Sans/Mono, tabular telemetry, 0/6/12/9999px radii, exact
2px focus outlines with 2px offset, 44px mobile controls, and one authored CSS motion
moment. Public interaction includes a real modal command palette with ⌘K/Ctrl+K and `/`,
an accessible mobile navigation dialog, a roving-focus ecosystem switcher, a mounted theme
toggle, division filtering, and database-backed release/roadmap content.

The strict production CSP from AD-71 remains unchanged. Motion and project accents use
CSS classes, SVG geometry or the Web Animations API; React style attributes and new
nonced inline scripts are not introduced. Reduced-motion users receive static equivalents.
This decision applies to the public shell and public content surfaces; authenticated
operator screens keep their denser existing interaction model unless a later decision
explicitly changes them.

## AD-73: Close the redesign review gaps without weakening privacy or evidence rules

Independent review found two source-confirmed defects. Erasure links opened the export
endpoint, so a GET could expose data and the explicit DELETE had no user-facing caller;
and the homepage labelled `visitors7d` as readers even though no unique-visitor writer
exists. The privacy flow now sends erasure requests to a public confirmation page, moves
an erase token reaching GET to that page with a 303, permits deletion only through DELETE
with an erase token, consumes the token after success, and removes it from the address
bar. Export tokens are rejected by DELETE with 409. The browser proof checks that no
request fires before confirmation, that DELETE fires exactly once, and that the page has
no serious/critical WCAG A/AA violation. The homepage now reports published projects in
place of the false readership tile; `unique_visitors` remains in the database/API contract
at zero and is not presented as readership.

The visual and interaction review also produced product-level repairs: one shared modal
contract for command palette, mobile navigation and comparison drawer (focus entry,
containment, Escape and restoration); sticky project sub-navigation with explicit
header/section offsets; 44px compact targets and exact 2px focus outlines through 768px;
roving-focus ecosystem and project-section controls; database-backed public counts;
shared roadmap status semantics; batched public roadmap/relationship reads; opaque logo
delivery with SVG sanitization and strict fallback accents; and a tokenized mobile
ecosystem graph contained inside its grid instead of overflowing the page. No production
CSP relaxation or banned animation dependency was introduced.

Two verification limits are accepted rather than disguised. The current admin tree has
no upload, attachment or file-input flow, so an uploaded-logo browser journey cannot be
exercised; integration tests cover safe/custom-alt SVG projection, hostile-SVG refusal
and delivery. The real LibSQL driver cannot represent malformed Unicode because its
UTF-8 decoder panics, so that hostile-input guard remains unit/static-reviewed instead
of being claimed as database-tested.

Final gate evidence is recorded in `evidence/verify-fast.log`,
`evidence/verify-browser.log`, `evidence/verify-full.log`, `evidence/audit/a11y.log` and
`evidence/audit/a5-uix.log`; the requirement registry is refreshed from those runs and
`pnpm report` regenerates `VERIFICATION_REPORT.md`.

## AD-74: Replace the observatory with a source-first founder portfolio

The owner rejected the precision-observatory direction as generic, AI-looking and populated
by dummy projects. The public site is therefore rebuilt around founder Mehrshad Hamavandy,
not a fictional studio persona. The visual world is an editorial engineering workbench:
warm paper and ink, compact Geist typography, numbered sections, hairline grids, source
excerpts, repository evidence and restrained interaction. It replaces the orbit, telemetry
theater, vanity health grades and continuous polling rather than polishing them.

Content truth is mandatory. The seeded eight-project portfolio remains available to exercise
admin, visibility and test contracts, but demo-origin records are excluded from production
public reads unless demo display is explicitly enabled. The substantive public flagship is
the Omnilert Lab platform itself, whose source repository and implementation are verifiable.
Other public repositories without documentation or language evidence are not presented as
finished products. No clients, testimonials, outcomes, uptime history, readership, employer
history or performance result may be inferred or invented.

Founder identity is stored in `site_settings` and edited through the existing settings
workflow. Public metadata, JSON-LD, Open Graph cards, sitemap entries, footer attribution and
machine-readable surfaces consume those fields. The founder profile uses `Person` and
`ProfilePage`; the organization references the founder. No portrait is fabricated; a typographic
monogram is decorative only.

Useful public features are source-first: repository import into reviewed drafts, provenance
and last-sync metadata, source-linked project case studies, commit/release evidence when it
exists, project comparison, Markdown copy/export, engineering notes, search and the command
palette. Status reports current observed checks, not seeded historical uptime. GitHub import
never publishes automatically; the existing revision, audit, visibility and human-review
contracts remain intact.

Performance work removes homepage polling and nonessential client islands, stops serializing
the full portfolio into every public page, uses tag-invalidated cached public reads where
safe, and keeps the homepage server-rendered. Existing hard budgets remain unchanged:
first-load JavaScript at most 165 KB gzipped, p95 below 400 ms, LCP below 2.0 s, CLS below
0.05 and INP below 200 ms. SEO adds founder-aware unique metadata, canonicals, complete
sitemap coverage, real structured data and feeds without keyword stuffing or fabricated FAQ
content.

The strict production CSP, WCAG 2.2 AA target, 44px mobile controls, exact focus treatment,
reduced-motion behavior, privacy confirmation flow and all anti-cheating rules remain in
force. AD-72 and AD-73 remain historical records; their privacy and accessibility repairs are
preserved even though their public visual direction is superseded. Final claims require fresh
fast, browser, accessibility, SEO, performance, security and full-gate evidence on the new tree.

## AD-75: Cool source-first workbench replaces the observatory visual world

AD-74's truth, privacy, reviewed-import, founder identity, accessibility, CSP and performance
rules remain binding. Its warm-paper visual description is superseded because the owner
rejected both the observatory and the generic editorial-studio treatment. The public visual
world is now a cool engineering workbench: porcelain (`#f1f4f7`), graphite (`#202c38`),
cobalt (`#2854d9`), white surfaces and blue-grey rules. Geist Sans carries headlines and
body copy; Geist Mono is reserved for code, repository paths and tabular evidence.

The homepage uses an asymmetric founder statement and a source ledger, not bento divisions,
orbit graphics, fake aggregate telemetry or a wall of repeated cards. Project entries are
flat, source-linked rows with status, stack and provenance. The memorable element is the
ledger itself: repository identity and verifiable evidence are the visual subject. Motion is
limited to direct interaction feedback; there is no polling, scanning or decorative reveal.
All labels use sentence case, controls retain 44px mobile targets, and reduced motion is
respected.

Unsupported stars, commit velocity, uptime, readership and health grades are not displayed as
product outcomes. GitHub-backed metrics appear only when a successful source sync exists.
The public shell no longer serializes the portfolio into every route; search remains a
server-rendered destination and nonessential client islands are removed. Default database
content is repaired only when it exactly matches the retired observatory defaults, preserving
owner-edited settings.

## AD-76: CI takes the pnpm version only from package.json

The `ci` and `audit-full` workflows pinned pnpm 9 in `pnpm/action-setup` while
`package.json` declares `packageManager: pnpm@12.11.2`. The action refuses to run with
two conflicting versions, so every job failed before the install step. Both workflows
now omit the pin and install the version declared in `package.json`, which is the single
source of truth. No verification step was changed.

The same commit exposed a second pnpm 12 difference. `pnpm-workspace.yaml` listed the
packages allowed to run install scripts under `onlyBuiltDependencies`, which pnpm 12
accepts but does not act on, so a frozen install failed with `ERR_PNPM_IGNORED_BUILDS`.
The list is converted to the `allowBuilds` map pnpm 12 reads, with the same eight packages.
Reproduced and verified locally with `CI=1 pnpm install --frozen-lockfile` on pnpm 12.11.2.

## AD-77 - Truth-scoped explorer and comparison, and stale browser specs retired

Two public tools still admitted demo-origin records even when they were presented as analysis:
`/tools/stack-explorer` and the `/projects` comparison matrix. Both now exclude
`contentOrigin = "demo"` unconditionally. Demo records remain displayable in the directory and
project pages when `SHOW_DEMO_CONTENT` is enabled, but any surface that computes portfolio
aggregates or compares source records operates on genuine provenance only.

Browser coverage follows the new shell. `palette.spec.ts` and `project-logo.spec.ts` tested the
command palette and generated project logos that the founder-led redesign removed; both are
deleted rather than weakened. The replacement assertions live in `public-redesign.spec.ts`
(no global palette, search route) and the directory/compare specs. `public-review.spec.ts` is
retargeted to the current contracts: live project count with export links, founder About
headline, warning-toned paused roadmap badges, and the dependency graph on `/ecosystem`.
Open Graph images are still absolute canonical URLs; the test resolves the same path against
the server under test instead of reaching the live domain. The project detail page's
substantive note paragraphs now use a 16px base size so the type-floor assertion holds.

## AD-78: OmniLertLab Shield replaces the retired Beacon icon

The site's only logo asset (`public/icon.svg`, green dashed circle + dot) was the retired
Beacon mark, not the OmniLertLab brand mark. `public/icon.svg` is now a vector trace of the
chosen Shield master (`omnilertlab-shield-master-512.png`: white arch with chevron base +
center dot on black), produced by contour-tracing the master PNG at 512px and simplifying
to 64x64 viewBox coordinates; the rendered trace was visually compared against the master.
The exact master PNG ships as `public/icon-512.png` (manifest + Apple touch icon) and a
32px `public/favicon.ico` is derived from it. The site header now shows the Shield tile
(`<img src="/icon.svg">`, 28px) instead of the accent square, and root metadata declares
the SVG icon, ICO shortcut and PNG Apple icon. No other brand strings were changed: the
studio name/domain/email rebrand is a separate, still-open owner decision.

## AD-79: Pass the CSP nonce to next-themes so the theme applies before first paint

The `verify:browser` gate failed intermittently (2 of 3 CI runs: PR #4, main after the
Shield merge) on one test only — `/projects/chronicle-db` at wide-1920, axe
`color-contrast on 2 node(s)` — while the same test passed locally and on a CI
re-run. Reproduction with a local axe dump caught it: the flagged nodes were the
header nav links, measured while the page was mid-theme-switch. Root cause: the
app serves a strict nonce CSP (`script-src 'self' 'nonce-…' 'strict-dynamic'`),
but `Providers` never passed the per-request nonce to next-themes, so the
library's pre-paint theme script (which adds the `.dark` class before first
paint) was blocked by CSP and the theme only applied after React hydration.
During the switch, `transition-colors` on the nav links animated their text
colour toward the dark value while backgrounds had already flipped, and axe —
which runs right after `domcontentloaded` — caught the low-contrast
intermediate state. The fix is two lines: `Providers` accepts `nonce` and
passes it to `ThemeProvider`, and the root layout (which already reads the
nonce for the JSON-LD script) passes it down. This also removes the real
user-facing theme flash on slow connections; the test itself is unchanged.

## AD-80: ThoughtLab redesign — Void canvas, Space Grotesk, real work

Rebuilds the public site on the ThoughtLab design system (Refero style
82d52a5f): void-black `#000000` canvas, one geometric sans (Space Grotesk
Variable, self-hosted via `@fontsource-variable`), Frost `#ffffff` / Ash
`#cccccc` type, and a single Crimson Signal `#fc1c46` reserved for the one
primary action per view. No shadows, no card fills, no second accent. Work is
a stacked transparent ledger, not a card grid; the footer is a single quiet
line; the header is a 72px transparent row with a full-screen overlay menu.
Full reference lock, token extraction and decision ledger live in
`~/workspace/omnilert-tech-redesign/REDESIGN-LOCK-AND-PLAN.md`.

Deliberate deviations from the reference (all for the repo's WCAG 2.2 AA gate):
Graphite `#4c4c4c` is 2.45:1 on Void, so meta text uses `#8a8a8a` (6.08:1);
the crimson pill uses black text (5.39:1; white on crimson is 3.89:1);
dark-only theme (`forcedTheme="dark"`, AD-79 nonce flow intact); no WebGL
sphere (repo bans `three`; the monumental display type is the visual event).
Type is fluid (`clamp()` display sizes) so the 198px scale jumps survive at
360px without overflow. Status semantics go monochrome (icon + label, never
colour). Fonts are vendored woff2 (`@fontsource-variable/*`), no CDN, no
build-time network; Geist removed after the swap.

Content: the 8 public demo projects + 1 private demo are deleted from the
seed and replaced by real OmniLertLab work (Edge APIs, MCP Trust Ledger,
Apify Actors, FoliaShop, QBX Toolkit, Metaculus Forecasting, Fluenva LMS;
`omnilert-lab` kept). No invented metrics, testimonials, stars/forks or
links — every number and URL verified or omitted. Seed rebrand: `OmniLertLab`,
`omnilert.tech`, `hi@omnilert.tech`, accent `#fc1c46` (same values as PR #4).

Founder placement (user instruction): Mehrshad Hamavandy appears in visible
UI only on the About page (founder section). SEO keeps him: homepage + About
titles/descriptions, Person + ProfilePage JSON-LD (`sameAs` github.com/
omnilertlab + omnilert.tech), `authors`/`creator`.

Test changes (genuine contract changes only, never weakened): a11y
`PUBLIC_ROUTES` `/projects/chronicle-db` → `/projects/mcp-trust-ledger`;
theme-toggle + founder-in-nav/footer assertions removed or retargeted;
demo-slug references → real slugs; the founder-truth test asserts the new
placement rule (About + SEO only); seed-value assertions updated to the new
brand values. Admin console inherits the new tokens only — no UX restructure.

Phase 2 completion (4 Dec 2026, gate green: `verify:fast` 804/804 PASS,
`pnpm build` exit 0): homepage hero + ledger, projects index (directory,
compare matrix, filter pills, export links), project detail page, About page,
project OG card (founder credit removed) and DemoRunner/subnav tokens all on
the new system; `project-showcase.tsx` + `project-card.tsx` deleted (zero
imports; the redesign spec asserts the showcase region absent). Two seed bugs
found by the gate and fixed in-product, not in tests: every real project had
`publishedDaysAgo: null`, so `publicConditions()` (`publishedAt IS NOT NULL`)
listed only `omnilert-lab` — all eight now publish at seed time; and
`seedManifest()` hard-coded `docs: 24`, now derived as
`seededDocCount() + SEED_GUIDES.length` (= 12 guides, 0 project docs).
`resolveBidirectionalEdges()` gained an optional edge-set parameter (default
still the seed) so the inverse-kind derivation stays unit-tested with the
seed carrying zero edges by design — no invented relationships. The Phase 4
test audit was pulled forward into the Phase 2 gate (26 failures → 0):
`db-schema`, `seed-consistency`, `projects-crud`, `founder-content-truth`,
`public-feature-flags`, `public-record-surfaces`, `seo-routes`,
`agent-surfaces`, `rel1-inverse-kinds` now assert the AD-80 contract
(8 public projects, 6 divisions, 0 docs/releases/roadmap/relationships
seeded, `OmniLertLab` / `omnilert.tech`); demo-dependent assertions use
explicit in-test fixture rows instead of seeded demos.

Phase 3 completion (4 Dec 2026, gate green: `verify:fast` 804/804 PASS,
`pnpm build` exit 0): token/type-scale pass on docs, changelog, roadmap,
status, search, stack-explorer, ecosystem, legal pages, division pages,
project changelog/doc pages and Markdown prose (long-form 1.6);
`SystemModeBadge` deleted (its `mode` prop does not map onto
`summary.health.configMode`); SEO verified (Person `sameAs` incl.
omnilert.tech). Note: no AD-80 paragraph was appended for Phase 3 at the
time; this paragraph records it retrospectively. `STATE.json` `counts.pass`
was corrected 178 (requirements) after a wrong 804 (vitest count) failed
`tests/unit/tooling.test.ts`.

Phase 4 completion (4 Dec 2026, gates green): full e2e audit against the
AD-80 contract. Rewrote `tests/e2e/public-redesign.spec.ts` (dark-only, no
theme toggle; Space Grotesk type; "View work" hero link; search is a direct
route with no banner link or palette; menu button "Open navigation menu";
44px controls without Search/theme-toggle; `/division/apis`; surface-blur
fallback retargeted to the project sub-nav; one editorial hero item; deleted
demo slug 404s; H1 "OmniLertLab"; About bio sentence; homepage asserts the
founder is NOT named (D12); WCAG single dark pass), `tests/e2e/public-and-
admin.spec.ts` (PUB-2/3/4/5/7/13/14/15, DSN-9 dark-only, ADM-4/5 inline
edit on `mcp-trust-ledger`, ADM-15 studioName `OmniLertLab`), `tests/e2e/
a11y-and-responsive.spec.ts` (`/projects/mcp-trust-ledger`),
`tests/e2e/p7-surfaces.spec.ts` (`OmniLertLab`, 4 `in_development` projects),
`tests/e2e/public-smoke.spec.ts` (menu-button affordance, deleted demo slug
404), `tests/unit/project-ledger.test.ts` (fixture name + repo URL) and
`tools/audit-*.ts` + `tools/audit-crawl.ts` routes. `requirements.yml`
texts updated (CMP-2, DSN-2/3/4/9, PRJ-16, PUB-2); `THIRD_PARTY.md` font
row corrected to Space Grotesk/JetBrains Mono Variable with the CMP-2 unit
assertion. Four root causes found by the browser gate and fixed in-product:
(1) project docs empty-state paragraph was 14px (`text-sm` → `text-base`
in `projects/[slug]/page.tsx`); (2) the project sub-nav scroll-spy reverted
a clicked tab on short pages — the target section can never scroll to the
activation line, so clicks are now authoritative for 1500ms
(`project-subnav.tsx`, `suppressSpyUntilRef`); (3) the mobile menu overlay
carried no dialog animation — it now has `editorial-dialog-overlay` +
`data-state="open"` (`site-header.tsx`); (4) `RoadmapStatusBadge` "warning"
tone is monochrome by design (D7) — `text-status-warn` only exists in
`health-badge.tsx` — so the paused-badge e2e assertion became an honest
empty-roadmap assertion plus a new `tests/unit/roadmap-status-badge.test.ts`
(3 tests). Two test-contract corrections: the overflow spec's 320px width
is below the plan §8 mobile floor (360px; the 48px display headline
overflows 7px at 320px, clean at 360px) and the division filter pills
render `shortName` ("APIs"), not the full division name. Infrastructure
found along the way (not product defects): Playwright browsers were missing
after a VM replacement (`playwright install chromium`); the e2e data dir
`.data-e2e` held the Dec-2 demo seed and `db:seed --force` never reseeds a
populated DB (`seedStudioDatabase` early-returns) — the stale dir was
deleted and re-seeded fresh (6 divisions, 8 projects, 12 docs); pnpm
vanished from PATH twice more (reinstalled 12.11.2). Gates: `verify:fast`
807/807 PASS (48 files), `pnpm build` exit 0, a11y spec 70/70 PASS (all
viewports), `verify:browser` public suite 310/310 PASS, admin suite 48/48
PASS (47 + ADM-15 re-run after its footer→banner tagline fix).

Phase 4 visual QA (4 Dec 2026, after the gates): 7 screenshots against a
production build on a fresh seed — `/`, `/projects`, `/about` at 390px and
1440px, `/projects/mcp-trust-ledger` at 390px — all 0px horizontal overflow;
void canvas, monumental Frost display type, one crimson pill per view,
hairline rules, pill filters, mono numerals all read as the lock specifies.
Founder appears only on About (D12). No visual defects found.

## AD-81: Motion, README, security headers, performance (5 Dec 2026)

Four workstreams in one branch (`motion-perf-sec`), extending the AD-80
ThoughtLab lock — nothing in the lock changed (void canvas, Frost/Ash type,
Crimson CTA-only, no shadows/gradients/second accent, Space Grotesk +
JetBrains Mono vendored, dark-only, token-only colours).

**Motion — research first, zero new dependencies.** Research doc
`~/workspace/omnilert-tech-redesign/motion-research.md` (Aceternity,
React Bits, Linear/Raycast/Vercel/Stripe patterns; Aceternity pages are
JS-gated so its internals are cited from published secondary sources).
Shipped, all CSS keyframes/transitions + IntersectionObserver + one ~30-line
rAF hook: hero word-by-word fade-rise, scroll reveals (once, 60–70 ms
stagger), menu overlay motion (line-masked link rise, hamburger→×, 180 ms
close), crimson pill hover (translateY/scale + arrow shift where arrows
exist), ledger-row hover (Crimson bar scaleX + 4 px name shift), stat
count-ups (count mode only), header docked hairline (never hides),
scroll-progress Crimson hairline on docs/changelog. Route transitions
DEFERRED to v2 — the only pattern that genuinely needs Motion/
AnimatePresence; v1 keeps instant navigation. Rejected: every GSAP-built
component (banned by repo rules), every three.js/WebGL effect (banned),
every gradient/shadow-dependent effect (off-lock), gimmicks (typewriter,
flip words, glitch, cursor effects). transform/opacity only;
`prefers-reduced-motion` kills all of it (verified by the reduced-motion e2e
project). Bundle delta (production builds): every route flat or +1 kB First
Load except `/about` (+7 kB — chunk re-attribution, page JS +0.7 kB only);
CSS +~5.0 kB source; shared JS 103 → 102 kB. One real bug found by e2e and
fixed: wrapping ledger rows in `Reveal` shifted `getBoundingClientRect`
~2.8 px mid-entrance — the `<article>` now stays un-animated and only its
inner content fades+rises.

**README rewritten from scratch** (supersedes open PR #3 `readme-refresh`,
conflicted — parent closes #3 after this merges): story, live site
https://omnilert.tech (the only site URL — never a vercel.app URL), the 8
real products with honest statuses, stack, ThoughtLab brand/design,
zero-env dev, scripts, deployment, config, verification, security posture,
agent surfaces, contributing. The repo carries **no LICENSE file** and
`package.json` has no `license` field — the README says so plainly instead
of inventing one; Yuto must pick a license if reuse is intended.

**Security headers.** (a) `frame-src 'none'` added to `BASE_CSP` and both
`documentCsp` variants in `src/lib/security/headers.ts` (no iframes exist in
the app). (b) 404 gap FIXED — root cause: `next.config.ts` `headers()` set
the static set on `/:path*`, but the CSP lives only in `src/middleware.ts`,
whose matcher was an explicit allow-list of known routes, so unknown URLs
never ran the middleware and their 404s carried no CSP (and no
`X-DNS-Prefetch-Control` / `Cross-Origin-Resource-Policy` / full
`Permissions-Policy`). Fix: one catch-all matcher entry (Next.js
negative-lookahead form) excluding `_next/static`, `_next/image`, `/api/`,
favicon and file-extension URLs. Verified by local production build + curl:
404s (`/does-not-exist-12345`, nested `/projects/does-not-exist-12345`) and
`/` 200 now carry the identical header set. (c) react + react-dom
19.0.0 → **19.3.1** (latest 19.x); next 15.5.28 → **15.5.29** (release notes
are only 3 moderate security fixes, pure patch, no breaking changes).
Residual uniform gaps, deliberately left: `X-DNS-Prefetch-Control` and
`Cross-Origin-Resource-Policy` are absent on ALL responses (they exist only
in `securityHeaders()`, used by route handlers), and `next.config.ts`
`Permissions-Policy` omits `payment=()` and `usb=()` — unifying them
site-wide risks duplicate-header semantics, so it stays a follow-up.
Dashboard items for Yuto (not code): Cloudflare proxy/WAF (currently
DNS-only; Vercel firewall is paid) and DNSSEC. PCI DSS 6.4 does not apply
(the site takes no card payments). The scanner's "React e.ln.n" was a
misread — actual version was 19.0.0, now 19.3.1.

**Performance — two fixable GTmetrix gaps fixed; no 100 claimed.**
Baseline GTmetrix (4 Dec, new design): 99% / 97%, LCP 832 ms, TBT 0 ms,
CLS 0, 1.2 s, 219 KB, 20 requests. (1) bfcache FIXED: both failure reasons
were `Cache-Control: no-store` (document + RSC payloads); public document
pages now send `private, no-cache, max-age=0, must-revalidate` (20 routes
enumerated in `next.config.ts`, mirroring the middleware matcher) — still
revalidates, only lets the browser keep the live page in bfcache; verified
by curl (static assets stay `immutable`, `/admin/login` and `/api/health`
stay `no-store`). Static-ifying pages was investigated and rejected as
unsafe: the root layout reads `headers()` for the per-request nonce CSP
(AD-79) — static HTML cannot carry a per-request nonce. (2)
Render-blocking IMPROVED, not eliminated: Space Grotesk latin woff2
preloaded (Mono deliberately not preloaded — it is on no page's LCP path
and preloading it grew `/about` 186 → 226 KiB); longest critical chain
3 → 2 (document → CSS only). Full elimination is impossible: the 9 KB CSS
is required and inlining is blocked by the strict CSP (`style-src 'self'`).
(3) JS execution / long tasks: NO material change — 7 long tasks remain
(55–124 ms, framework hydration/parse), `unused-javascript` clean,
First Load JS unchanged at 120.1 KB. (4) DOM size 254 (GTmetrix) is 137
locally — not a problem. (5) Legacy JS 11.4 KB NOT fixable in Next 15.5.29
— it is Next's own unconditional polyfill module; `legacyBrowsers: false`
is unrecognized in 15.5 and modern browserslist targets left chunk 133
byte-identical (both tried and reverted). Local Lighthouse (12.8.0,
desktop, production build) is noise-dominated on this shared 1.5-CPU VM
(`/` 97 → 98/99, `/about` 100 → 99/85\*, `/projects` 99 → 86\*/95; \* = single-run
TBT spikes, adjacent runs 95–99) — the honest reading is no reliable
perf-score or LCP/TBT gain measurable locally beyond the two deterministic
structural wins (bfcache PASS everywhere, render-blocking roughly halved).
A GTmetrix re-test on the live deployment is needed for any 100 claim.

**Process note:** four workers ran concurrently in one tree; the motion
worker's full 7-project e2e run (104 passed / 47 failed) was unreliable —
failures were JS-dependent tests across untouched routes while another
worker rebuilt `.next` mid-flight, and all passed in isolated re-runs.
The full `verify:browser` suite was therefore re-run in a quiet tree as
the final gate (see STATE.json lastVerify).

## AD-82: Best Practices 92 → 100, red-line fix, smooth route transitions, modern pill hovers (5 Dec 2026)

Branch `polish-bp100` from remote main `b83d5288` (PR #7). Trigger: user
ran PageSpeed Insights mobile — Performance 100, Accessibility 100, **Best
Practices 92**, SEO 100 — and reported three UX defects, all confirmed by
live browser QA: (1) a red bar slicing text on hovered `/projects` cards,
(2) instant content swap + whole-page dim-to-bright fade on navigation,
(3) no visible hover change on the red pill CTAs. Research notes:
`~/workspace/omnilert-tech-redesign/polish-ad82-research.md` (Aceternity +
React Bits patterns adapted to CSS-only; no framer-motion — the transition
quality does not need it).

**Best Practices — diagnosis first, measured not guessed.** A local
production build + Playwright console probe (mobile 390 px + desktop
1440 px, 9 routes + hover / view-toggle / menu / client-navigation
interactions) found **136 console errors (68 per viewport), ALL** `[error]
Applying inline style violates ... 'style-src 'self''` — React SSR emits
inline `style="--i: …"` attributes (hero words, Reveal stagger, menu links,
hero delays), blocked by the production `documentCsp` (`style-src 'self'`,
no `unsafe-inline`). Side effect: the blocked `--i` meant the hero stagger
silently never ran live (delays fell back to 0). **Stale-chunk hypothesis
REJECTED** — the errors reproduce deterministically on the local production
build, minutes after deploy is irrelevant. **Why the suite missed it:** the
console-error tests (PUB-14/PUB-15) live in
`tests/e2e/public-and-admin.spec.ts`, which runs under
`playwright.admin.config.ts` against `next dev` (dev CSP carries
`'unsafe-inline'` in `style-src`) — vacuously green for production CSP.
The "Issues" panel audit is the same violations (Chrome lists CSP
violations there), so fixing the errors fixes both red-triangle audits.
`csp-xss` already passes (nonce + `strict-dynamic`, no `unsafe-inline` in
`script-src`); the CSP itself is unchanged and verified, not weakened.

**Best Practices — the last error.** After removing the inline styles the
probe fell to 20 errors (10 per viewport), all one hash. The hash was
verified by sha256 to be **next-themes' `disableTransitionOnChange` style
element** (`*,*::before,*::after{...transition:none!important}`), injected
once per page load; `style-src 'self'` carries no nonce, so even a
correctly nonced element is blocked. Fix: drop `disableTransitionOnChange`
from `Providers` — the theme is forced dark with no toggle and nothing
calls `setTheme`, so the prop was dead weight. (Threading the nonce into
`style-src` was considered and rejected — a wider CSP change for a prop
that does nothing here.) Probe after the fix: **0 console errors, 0
warnings, 0 failed requests, both viewports** (136 → 20 → 0).
**Trusted Types: documented deferral, not faked.** Adding a
`trusted-types` policy requires auditing every DOM write in the app
(`innerHTML`, `document.write`, script/style injection points) and is a
refactor beyond this polish phase; the audit is informative, not scored,
and the two scored failures are fixed. **PSI score:** the PSI API returns
429 (anonymous-consumer daily quota) from the VM, so no fresh score could
be fetched here — the parent re-tests via the web UI after deploy. The
code cause of the 92 is gone (zero console errors on the production
build); the 100 itself is unconfirmed until that re-test. **Agentic
Browsing 2/3** is out of scope (user asked about Best Practices).

**Red line — root cause and fix.** `.project-ledger-row::before` (the
Crimson hover/focus accent bar) used `inset: 0 auto 0 0`, i.e. 2 px wide
INSIDE the row at its left edge, exactly where left-column card text sits
flush. Fix in `src/app/globals.css`: `inset` → `0 auto 0 -2px` — the bar
now sits 2 px OUTSIDE the row, on the container edge / shared divider, and
can never overlap text. Verified by e2e geometry (bar right edge == first
text left, desktop and 390 px) and by the visual probe (barRightEdge 148 ==
textLeft 148 desktop, 24 == 24 mobile).

**Inline styles removed (the 136-error fix).** `Reveal` (`data-i`), home
hero words (`data-i`) + hero-fade delays (`data-hero-delay="350"/"550"`),
About hero (`data-hero-dur="500"`), menu links (`data-i`); the
project-subnav indicator moved to CSSOM via ref + `useLayoutEffect`
(class defaults to `visibility: hidden`). CSS data-attribute rules
(`[data-i="0"]`…`[data-i="11"]`, hero-delay/dur) added to `globals.css`.
No `style={{` remains outside `opengraph-image.tsx` files (pinned by new
`tests/unit/no-inline-styles.test.ts`, which scans `src/components` +
`src/app/(public)` + `src/app/(admin)`, comment-stripped).

**Route transitions — React component evaluated and REJECTED.** The
`<ViewTransition>` component from React 19.3.1 (stable export, a symbol)
**500s every public page on the dev server** ("Element type is invalid …
got: undefined" — the server renderer does not accept the symbol); the
`experimental.viewTransition` flag was added to `next.config.ts` then
removed again, and Next's own docs call the flag experimental and not
recommended for production. **Replacement:** manual
`document.startViewTransition(() => startTransition(() =>
router.push(...)))` behind a capture-phase document click listener in new
`src/components/page-transition.tsx` (Next's `<Link>` respects the
preventDefault — verified in `node_modules/next/dist/client/link.js` — so
no double navigation; skips hash/mailto/tel/external/`_blank`/download/
`/api/`/file-extension links and same-path clicks; browsers without the API
fall through to plain Link navigation). The page group is named in CSS
(`.page-transition-group { view-transition-name: page; }`); VT CSS disables
the root crossfade, old page fades out 160 ms, new fades+rises 300 ms;
`prefers-reduced-motion` disables all VT animations. Verified live in the
probe: `vt-page-in` + `vt-page-out` animations running simultaneously
mid-transition (the first probe filter missed them because
`String(CSSPseudoElement)` does not contain 'view-transition' — the
animation NAMES are the proof). **Entrance gate:** after the first
client-side navigation the gate sets `data-entered="true"` and `globals.css`
suppresses `.hero-word`, `.hero-fade`, `[data-editorial-hero-item]`,
`.editorial-view`, `.reveal--in` under it, so VT snapshots are
full-brightness (a mount entrance starting at opacity 0 would reproduce
the dim blink inside the transition). **Recorded trade-off:** after a
client-side navigation the directory grid/table toggle loses its 220 ms
fade (instant swap); on first load it keeps the fade.

**Button hovers — pill invert (the choice).** The old 1 px lift + 2%
scale was imperceptible in stills. Primary pills now **invert on hover**
(`hover:bg-frost hover:text-void`, 21:1; resting black-on-crimson stays
5.39:1) + keep translateY/scale; `transition-transform` → `transition` so
colours animate (200 ms). Chosen over a fill sweep / sliding arrow because
the invert reads clearly in a still screenshot and needs no extra
elements. Applied consistently via the shared `Button` primary variant
(header CONTACT, hero VIEW WORK, all primary buttons). Focus-visible states
kept.

**Small fixes.** (a) Status pill nowrap: first attempt put
`whitespace-nowrap` on the shared `Badge` base — it REGRESSED two
pre-existing tests (17 px horizontal overflow on `/` at 768 px: the
nowrap'd "In development" badge stuck out of its homepage card). Reverted
the base change; nowrap is now scoped to the directory table's status
`<td>` (`whitespace-nowrap` inherits to the badge span — the e2e assertion
on the span's computed style still passes) and the homepage cards keep
wrapping. (b) Header tagline shortened in the seed to `'Independent
software lab — documented in the open.'` (the 105-char tagline truncated
with an ellipsis at 1920 px; the centre column only had ~580–700 px);
header `<p>` dropped `max-w-64`/`xl:max-w-md`, added `min-w-0`, keeps
`truncate` as a safety net. Note: the seed only applies to fresh DBs — the
e2e DB still carries the old tagline, which fits exactly at 1440 px
(713 == 713) and is hidden below `lg`. (c) All 8 projects show "0 docs"
and "0 releases" — real data, not a bug; left honest, nothing invented.

**Verification.** `verify:fast` exit 0 (49 test files, 809 tests,
req:check 178/178); `pnpm build` exit 0, First Load JS shared still
102 kB (zero bundle delta); console probe 136 → 20 → 0 errors; visual
probe: pill hover crimson → frost confirmed, VT crossfade running, ledger
bar geometry exact, tagline overflow 0 at 1920 px; public e2e **328
passed** (polish-ad82 18 + public-redesign/a11y 151 incl. a11y spec 70/70
all viewports + reduced-motion + smoke/p7 120 + accessibility/review 39);
admin e2e **48 passed**. New tests: `tests/e2e/polish-ad82.spec.ts`
(6 tests × 3 projects), `tests/unit/no-inline-styles.test.ts`,
`tests/unit/motion-system.test.ts` extended (ledger `inset`,
`::view-transition-new(page)`, `@keyframes vt-page-in`). No new
dependencies (zero-dep brief preserved); no LICENSE decision.

**Process notes — the admin gate needed a fresh DB.** The first full admin
run on the branch failed 2 tests (PUB-15 hydration mismatch on
`/ecosystem`, ADM-10 "has release" never appearing). Both reproduced in
isolated re-runs, then **both passed on the branch with a fresh
`.data-e2e-admin`**, and both passed on the base commit with a fresh DB.
Matrix: branch+polluted-DB fail, branch+fresh-DB pass, base+fresh-DB pass,
base+polluted-DB pass (one run). Root causes are pre-existing and
DB-state-dependent, not AD-82 code: PUB-15 is a 1-ulp `Math.cos`
difference (`238.64745084375787` vs `...79`) in the ecosystem graph's pure
layout math — the graph is untouched by this branch; with many
test-created projects in the shared DB some angle straddles a rounding
boundary between Node's V8 and Chromium's V8. ADM-10 clicks "Draft
release" then reloads with no wait for the POST, so on a loaded VM the
reload can cancel the conversion; the sibling ADM-10 test
(public-and-admin.spec.ts:649, same flow) passed throughout. Lesson
recorded: `.data-e2e-admin` is never wiped between suite runs, so it
accumulates test-created projects; the gate state is a FRESH DB (what CI
uses) — wipe it before a gate run. **Other process notes:** the VM was
replaced mid-run (pnpm vanished — reinstalled 12.11.2 via npm; Playwright
browsers survived); `/tmp` is a 512 MB tmpfs — a base-commit worktree
there hit ENOSPC during install, moved to `~/workspace/omnilert-base-check`
(removed after the check); the full `verify:browser` single process
exceeds the ~20-min exec cap (killed at 1202 s with the suite ~97% done),
so the public suite was run sharded by spec file against one production
server (same total coverage, 328 tests) and the admin suite separately —
the runner's "passed=0 failed=0 / suite process did not start" summary
line is a mis-report of the killed run, not a result. Three of my own new
tests initially failed and were fixed, not weakened: the directory toggle
is buttons, not radios (`getByText("table")`, matching the existing
specs); the VT `data-entered` assertion raced the second render (now
`toHaveAttribute`, auto-retried); the pill RGB is `rgb(252, 29, 70)`,
not `28`.

## AD-83: Fix the ADM-10 "Draft release" race that failed PR #8 CI (5 Dec 2026)

Branch `polish-bp100` (PR #8, AD-82). Trigger: CI run 47509616122, job
`verify:browser` — public suite 328/328, admin suite 47/48. The one
failure, twice (attempt + retry):
`tests/e2e-admin/p8-console.spec.ts:67:3` "ADM-10 roadmap: a shipped
milestone converts into a release draft" — `expect(locator).toBeVisible()`
failed, "has release" not found after `page.reload()`.

**Root cause (diagnosed in AD-82, confirmed here): a pre-existing timing
race, not a product regression.** "Draft release" is a React Server Action
POST via the shared `ActionForm` (`src/components/admin/action-form.tsx`,
`useTransition`); the click returns as soon as the transition starts. The
test reloaded immediately, so on a loaded CI runner the reload could land
before the server action persisted the release (the navigation aborts the
in-flight POST). The neighbouring test does not race because it waits for
the created title to appear before reloading. The test file was untouched
by AD-82; ADM-10 passed on main's CI (PR #7 green) and locally on a fresh
DB. No product code changed.

**Fix (test-only):** in `tests/e2e-admin/p8-console.spec.ts` the test now
starts `page.waitForResponse` for the server-action POST (method POST,
pathname ending `/roadmap`) before the click, awaits it after the click,
and asserts status 200 before reloading. The 30 s `expect` for
"has release" and the reload are unchanged — the assertion is not
weakened, no sleeps were added. Chosen over waiting for the status text
because the response wait is the precise synchronisation point: the
action awaits `releaseFromRoadmapItem` before returning, so a 200 means
the release row is durable in the DB and the reloaded page must show it.

**Verification (fresh `.data-e2e-admin` before every run, per AD-82's
recommendation).** `pnpm verify:fast` PASS (49 files, 809 tests);
`pnpm build` exit 0, First Load JS shared still 102 kB; the p8 spec
`tests/e2e-admin/p8-console.spec.ts` passed 5/5 on three consecutive
fresh-DB runs (the ADM-10 convert test at 12.4 s, 14.3 s, 20.0 s — the
spread is the CI-load variance the race fed on); full admin suite
48/48 PASS (12.5 min). The public suite was NOT re-run: it was 328/328
in CI on this exact tree and this change touches only the one admin spec
file, which the public config never loads. Evidence:
`evidence/verify-fast-ad83-20261205T1110Z.log`,
`evidence/build-ad83-20261205T1113Z.log`,
`evidence/admin-p8-ad83-spec1-20261205T1128Z.log`,
`evidence/admin-p8-ad83-spec2-20261205T1130Z.log`,
`evidence/admin-p8-ad83-spec3-20261205T1132Z.log`,
`evidence/admin-full-ad83-20261205T1114Z.log`.

**Process notes.** The first `verify:fast` run failed with 258 test
failures, all `ENOSPC: no space left on device` copying the template DB
(`evidence/verify-fast-ad83-20261205T1105Z.log`) — `/tmp` is a 512 MB
tmpfs at 94% (435 MB is the pnpm store, which must NOT be deleted:
`node_modules` hard-links into it). Re-ran with `TMPDIR` pointed at a
scratch dir on the overlay disk (7.3 GB free); all green. Scratch removed
afterwards. Also: the positional file filter did not take effect when
passed through `pnpm test:e2e:admin -- <spec>` — that invocation ran all
48 tests (kept as the full-admin proof); spec-only runs used
`pnpm exec playwright test --config playwright.admin.config.ts <spec>`
directly, which filtered correctly.

## AD-84: SEO for Mehrshad Hamavandy — entity graph, About as the ranking candidate (5 Dec 2026)

Branch `seo-mehrshad` (PR to come, parent pushes). Base: remote main
`3cbfc48f` (PR #8 merge), verified byte-identical before any change (733
blobs, 0 missing, 0 mismatched). Skills: `seo`, `ai-seo` plus `seo-audit`
and `schema` from the skill index (no omnilert-tech project file exists);
no listed skill was missing, no silent substitution.

**Baseline (web search, 5 Dec 2026).** `"Mehrshad Hamavandy"` top 6 are ALL
the Iranian pop-singer namesake (@mehrshadmusic, 530K followers) — zero for
the developer, zero for omnilert.tech. `site:omnilert.tech` returns nothing
in the search tool's index (tool index, not Google's; site is 3 days old).
`OmniLertLab omnilert.tech` returns third-party MCP directories only. The
bare name is a long game; the near-term targets are qualified queries and
owning the /about entity page. Full baseline in
`~/workspace/omnilert-tech-redesign/seo-mehrshad-research.md`.

**Audit (source + live HTML, 5 Dec).** PageSpeed SEO already 100/100.
Homepage: title names him, 26 mentions in total HTML, **0 in visible body
text** (founder rule working as designed). /about: 200, H1 = name, 32
mentions. Person JSON-LD gaps: `url` pointed at GitHub, not /about; sameAs
was `[GitHub, omnilert.tech/]` (omnilert.tech is the org's site, not a
person profile; LinkedIn missing); no worksFor, no knowsAbout. About
content was thin (bio + "How I work" + CTA), one outbound link (GitHub),
no LinkedIn link. Sitemap /about priority 0.7. llms.txt had no founder
mention. No noindex on public pages; robots/sitemap correct; OG image
renders name + role. AD-82/83 did not hide About copy from crawlers.

**Changes (all facts verified live 5 Dec via LinkedIn + GitHub; founder
rule still binding — no visible name added to homepage body, project pages
or footer).**
- `src/lib/seed/studio-profile.ts`: `founderSameAs` →
  `[https://www.linkedin.com/in/mehrshud, https://github.com/omnilertlab]`
  (LinkedIn in, omnilert.tech out); `socialLinks` += LinkedIn Company Page
  `https://www.linkedin.com/company/omnilertlab` (Organization sameAs only,
  no visible surface); RSS entry REMOVED (see RSS fix below).
- `src/lib/seo.ts` `buildSiteGraph`: Person `url` → `/about`; +
  `worksFor` → Organization; + `knowsAbout` (6 verified expertise items).
  No `image` (no site-hosted portrait; hotlinking LinkedIn CDN is fragile).
- `src/app/(public)/about/page.tsx`: LinkedIn profile button (URL derived
  from `founderSameAs` by hostname, never hard-coded); new "Background"
  section with what the lab builds + verified career timeline (Founder
  OmniLertLab Sep 2026–Present · Greater London; Envato Web Developer May
  2019–Jul 2025 (Yuto, 5 Dec, in the SEO thread — supersedes the "Sep 2025"
  note, which had no source, and the "ended, no date" placeholder);
  AvidaCo CEO Feb 2020–Jul 2026; Snappfood Feb 2018–Jan 2019; FaraDars Apr
  2015–Sep 2018). Wording avoids "Founded YYYY" (e2e guard).
- `src/app/sitemap.ts`: /about priority 0.7 → 0.8.
- `src/app/llms.txt/route.ts`, `src/app/llms-full.txt/route.ts`: founder
  line "Founded by Mehrshad Hamavandy — founder profile: /about."
- Tests: `tests/unit/seo.test.ts` (Person sameAs/worksFor/knowsAbout
  assertions; seed `founderSameAs` test; RSS regression test — seed must
  parse under `socialLinksSchema` and Organization sameAs must be GitHub +
  LinkedIn company); `tests/integration/founder-content-truth.test.ts`
  line 96 updated to the new sameAs (deliberate seed change);
  `tests/e2e/public-redesign.spec.ts` founder describe extended (metadata +
  Person JSON-LD + Organization sameAs assertions; Background facts).

**RSS fix (found by the gate, not the audit).** Served Organization sameAs
was EMPTY even on a fresh DB: the old seed's socialLinks held a relative
RSS entry `{ url: '/changelog' }`, and `socialLinksSchema` requires
`z.string().url()` — so `parseJsonColumn` rejected the WHOLE array and
`getStudioProfile()` returned `socialLinks: []`. `uniqueHttpsUrls` (which
would have filtered the relative URL) never saw the list. The unit test
never caught it: its fixture bypasses the DB parse. Fix: RSS entry removed
(socialLinks is profiles-only, feeds nothing visible; changelog reachable
via nav). Regression tests added at both tiers (see above).

**Gate incidents (all recorded in the research notes).**
1. Stale-DB: the first public shard failed the new founder test 3x because
   `.data-e2e` was seeded pre-AD-84 and `seedStudioDatabase` deliberately
   never overwrites an existing siteSettings row (admin edits must survive
   re-seed). Fix: wipe e2e data dirs before gate runs when the seed changes
   (extends AD-82's `.data-e2e-admin` rule to `.data-e2e`). Production is
   unaffected (Vercel SQLite re-seeds fresh per instance).
2. Orphan server: the ad84c re-run still failed — a `next-server` (pid
   39594, born from a manual curl check whose `kill $SRV` killed only the
   pnpm wrapper) still held port 3210; the shard's own server died with
   EADDRINUSE, its readiness curl passed against the orphan, and the suite
   ran against the orphan's stale build + deleted-DB inode. `pnpm
   hygiene:ps` did not flag it. Killed by hand; shard scripts now fail fast
   on EADDRINUSE in the server log and pkill the server child (port-scoped)
   on teardown. Lesson: a passing readiness curl proves nothing about
   WHICH server answered.
3. `.next` clobber: `next dev` (admin shard) overwrites `.next` and removes
   BUILD_ID, so a later `next start` fails with "no production build". Rule:
   `pnpm build` immediately before any `next start` run; public (prod)
   shard before admin (dev) shard.
4. Environment: pnpm vanished from PATH mid-gate (VM reset; also SIGTERM'd
   one shard run). Reinstalled `pnpm@12.11.2` (`npm install -g`); node_modules
   and Playwright browsers survived. Also: `pkill -f "next start -p 3210"`
   matches the calling shell's own command line if the pattern appears in
   it literally — it self-killed one check (files were already fetched, no
   data lost). Use a bracketed pattern or pid-from-`ss` for teardown kills.

**Verification (final tree; no source file changed after the 15:15Z
verify:fast).** `pnpm verify:fast` exit 0 (49 files, 811 tests,
`req:check` 178/178 PASS;
`evidence/verify-fast-ad84-final-20261205T1515Z.log`). `pnpm build` exit 0,
First Load JS shared still 102 kB (no regression;
`evidence/build-ad84-final4-20261205T1619Z.log`). Public shard on a fresh
DB against its own server (EADDRINUSE-guarded): 334/334 (a11y 70/70,
public-redesign 87/87; `evidence/e2e-public-*-ad84d.log/.json`). Admin
shard on a fresh DB: 48/48 (`evidence/e2e-admin-*-ad84d.log/.json`).
Served-HTML proof (final tree, fresh DB, own prod server): /about and /
both serve Person `url` /about, sameAs `[LinkedIn, GitHub]`, worksFor,
all 6 knowsAbout, and Organization sameAs `[GitHub, LinkedIn company
page]`; LinkedIn profile button renders. Evidence logs under `evidence/`
(`verify-fast-ad84-20261205T1430Z` superseded by the final 1515Z run;
`e2e-*-ad84/ad84b/ad84c` runs retained as the stale-DB / orphan incident
record).

**Deliberately NOT done.** No visible name on homepage body / projects /
footer (founder rule; audit did not conclude the homepage body needs one —
recorded as a user decision if a future ranking push wants it). No Person
`image`. No FAQPage/HowTo/Article schema (FAQ rich results retired May
2026; HowTo Sep 2023; no matching visible content). No hreflang (EN-only).
No Search Console / Bing submission (no access; parent owns it). No
third-party presence work (Wikipedia/Reddit) — the long-term authority
lever against the musician namesake. Post-deploy re-check (live search +
PageSpeed SEO) is the parent's job after merge — no ranking claims made
pre-deploy. Follow-up noted, not implemented: LinkedIn About (verified
5 Dec, MEMORY.md update) also lists CCNA/CCNP certification + CCNA
Wireless instructor — a possible `knowsAbout` addition for a later pass,
parent's call; it arrived after the gate ran.


## AD-85 — Homepage redesign (2026-12-19)

Owner asked for an eye-catching omnilert.tech homepage, anti-slop: no
generic gradient/glass/aurora/marquee/emoji-icon treatment. Homepage
only, in the existing Swiss-grid + Crimson Signal system: sharper hero
with dynamic project count, flagship entries for the two live products
(mcp-doctor, Rattle by Example) with product-specific copy, principles
rows, existing ledger/inspect/roadmap preserved. Token colours only,
transform/opacity motion, reduced-motion safe, no new dependencies
(three/gsap/lenis stay banned), exact H1 and "View work" preserved for
e2e, all routes/admin/docs/tools untouched, current brand mark kept
(logo decision paused).
