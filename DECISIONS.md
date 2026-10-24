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
