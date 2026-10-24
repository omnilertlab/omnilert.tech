# AGENTS.md - Atelier Foundry engineering rules

This repository builds the Atelier Foundry platform described in `brief.md` (BRIEF.md).
`HARNESS.md` is the operating contract; `AUDIT.md` describes the post-build release audit.
Every agent working in this repository must follow the rules below without exception.

## H1 Mission
Build the product described in BRIEF.md, test everything, deploy. Never ask the owner questions:
decide from the brief and record the decision in `DECISIONS.md`.

## H2 Session protocol
1. Read `AGENTS.md`, `STATE.json`, and only the BRIEF.md sections for the current phase plus the
   requirement IDs they cite.
2. Complete the current phase fully (implement, test, fix).
3. Phase gate: the required verification tier passes; `requirements.yml` carries evidence;
   `STATE.json` is updated; changes are committed; `pnpm report` regenerates
   `VERIFICATION_REPORT.md`.
4. Continuous multi-phase mode: after a green gate, advance to the next phase immediately.

## H3 State files (only these)
`STATE.json`, `requirements.yml`, `DECISIONS.md`, `OWNER_TODO.md`, `THIRD_PARTY.md`,
`RUNBOOK.md`, `VERIFICATION_REPORT.md` (generated only), `DONE_CODE.flag` (P11 only).
Audit mode adds `AUDIT_STATE.json`, `audit-requirements.yml`, `AUDIT_FINDINGS.yml`,
`AUDIT_REPORT.md` (generated only), `AUDIT_PASSED.flag` (A13 only).
Do not create scratch or tracking files in the repository root.

## H4 Requirements
Every bracketed `[ID]` in BRIEF.md is transcribed into `requirements.yml` in P0.
`pnpm req:check` fails when an ID is missing or a verifier does not exist;
`pnpm req:check --strict` additionally requires PASS or BLOCKED_OWNER plus evidence.

## H5 Evidence and honesty
A status may be PASS only when its verifier actually ran and passed and the output is saved
under `evidence/`. Never fabricate logs or claim independence you did not have.

## H6 Anti-cheating
Never delete, skip, weaken, or trivially rewrite a test or verifier to make a gate pass.
Never lower a threshold, hide an error, or mark PASS without running the verifier.

## H7 Verification tiers
- `pnpm verify:fast` - typecheck, lint, test, design:lint, content:scan, license:audit,
  req:check, hygiene:ps. Required at the end of every phase.
- `pnpm verify:browser` - Playwright + axe across core viewports (UI phases).
- `pnpm verify:full` - fast tier plus build, security scan, bundle budget, all viewports and
  browsers, performance, privacy proofs (P10, P11, and 3x at A13).

## H8 Output hygiene
Every verification run writes a timestamped log under `evidence/`; logs are committed.
`pnpm hygiene:ps` removes project-owned orphan browsers/servers between phases.

## Platform rules
- Node.js >= 20.11.0, pnpm. Windows-first: no POSIX-only shell syntax in scripts.
- Next.js 15 App Router, React 19, TypeScript strict (`noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noImplicitOverride`), Tailwind CSS v3 tokens from
  `tailwind.config.ts`, Drizzle ORM + LibSQL (`.data/foundry.db` in zero-env mode).
- Zero environment variables required for a fresh clone: every subsystem falls back to a
  safe local/mock driver and the seeded studio profile.
- Never import `three`, `@react-three/*`, `gsap`, or `lenis` anywhere in the repository.
- Brand strings and the primary domain come from `site_settings` via the seed module
  `src/lib/seed/*`; no product surface hard-codes them.
- All user-supplied HTML/Markdown is sanitized; all API input is validated with zod.
- Accessibility target: WCAG 2.2 AA. Design target: Swiss grid, 4px spacing baseline,
  token-only colours, radii and typography.

## Commands
```
pnpm install --frozen-lockfile
pnpm dev
pnpm verify:fast
pnpm verify:browser
pnpm verify:full
pnpm report
pnpm req:check [--strict]
pnpm manifest:check
pnpm hygiene:ps [--force]
```

## Ambiguity policy
Resolve autonomously from BRIEF.md, choose the least surprising option, and append a numbered
AD-nn entry to `DECISIONS.md`. Never block on questions.
