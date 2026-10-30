# Compliance & Regulatory Matrix ([AUD-DLV-2], [AUD-CMP-1]..[AUD-CMP-10])

Verified against the audited commit; every proof cites evidence produced in this audit
cycle (see the `last_run` stamps in `audit-requirements.yml`).

## CMP-1: Section 12 "DO NOT" hard guardrails

| # | Guardrail | Proof | Evidence |
|---|-----------|-------|----------|
| 1 | No pausing between phases; no user questions | Continuous multi-phase execution; every decision recorded autonomously | `DECISIONS.md` (AD-1..AD-71), phase-gate commit history in git |
| 2 | No unapproved root tracking files | Root contains only the H3/STT-1 lists; `audit:check` registers every tracking file | `evidence/audit/a0-preflight.log`, `pnpm audit:check` (OK) |
| 3 | No orphaned node/Playwright/dev-server processes | `hygiene:ps` after every gate, all green | `evidence/verify-fast.log`, `evidence/verify-browser.log` |
| 4 | No artifacts stranded in `.cleanroom/` | Audit artifacts live in the primary root and are committed per phase | git history (A0..A9 gate commits), `pnpm audit:check` |
| 5 | No hard-coded studio branding/divisions/projects | All surfaces read `site_settings`/DB via the seed module; seed-vs-content alignment asserted | `evidence/verify-fast.log` (seed-consistency, content:scan), `evidence/audit/consistency.log` |
| 6 | No three/@react-three/gsap/lenis imports | Static guard test enumerates the banned packages; zero imports | `tests/unit/arc-stack.test.ts` (passes in `evidence/verify-fast.log`) |
| 7 | No `process.env` outside config.ts/next.config.ts | CFG-1 guard test enforces the allowlist; one documented exception: `src/middleware.ts` reads only `NODE_ENV` (build-time mode constant; Edge runtime cannot load `server-only` config) | `tests/unit/config-modes.test.ts` in `evidence/verify-fast.log`, `DECISIONS.md` AD-71 |
| 8 | No unsanitized SVG/Markdown, no eval/new Function | Allowlist sanitizer strips scripts/styles/handlers; `security:scan` + `content:scan` clean | `tests/unit/sanitize.test.ts`, `evidence/verify-fast.log`, `evidence/audit/security.log` |
| 9 | No private/unlisted/draft data in public surfaces | Public gates (`visibility`, `published_at`, `deleted_at`) asserted; crawl of every public route clean; MCP + llms.txt tested | `evidence/verify-fast.log` (public-surfaces, seed-consistency), `evidence/audit/crawl.log`, `evidence/audit/consistency.log` |
| 10 | No plaintext waitlist emails/TOTP/session/API tokens | Envelope encryption (`isEnvelope`, rotate) unit-tested; waitlist PII encrypted at rest | `evidence/verify-fast.log` (security.test.ts), `evidence/audit/security.log` |
| 11 | No Tier B flag enabled without signed legal review | `LEGAL_GATED_FLAGS` + `hasSignedLegalReview` + `LegalReviewRequiredError`; `docs/legal-review-signed.json` absent in zero-env mode, so the flags cannot be enabled | `tests/unit/tooling.test.ts` in `evidence/verify-fast.log`, `src/lib/services/settings.ts` |
| 12 | No BRIEF edits, weakened tests, or premature flags | BRIEF.md untouched in audit history; H6 honored; no flag files exist before the final gate | git log for `brief.md`, repository root listing |

## CMP-2: Disclaimer matrix

| Surface | Required block | Proof |
|---------|----------------|-------|
| Home, /projects, /projects/[slug] | Portfolio/data attribution + "not affiliated" line from settings | crawled 200 with blocks rendered (`evidence/audit/crawl.log`) |
| /docs, /docs/[slug], project docs twins | Methodology + accuracy disclaimer (seeded content) | `evidence/audit/crawl.log`, `evidence/verify-fast.log` (content:scan) |
| /status, /tools/stack-explorer | Data-source attribution and no-guarantee wording | `evidence/verify-browser.log` (rendered, axe-clean) |
| /disclosures | Monetization disclosure page (present, linked in footer) | `evidence/audit/privacy.log` (crawled, consent-clean) |
| /changelog, /roadmap | Release accuracy disclaimer via shared layout | `evidence/audit/crawl.log` |

## CMP-3: Disclosure and labeling

- No monetized element is rendered at all in the zero-env build: the commercial flags are
  legal-gated (CMP-1 #11), so there is no sponsored/affiliate content to label; the
  disclosure framework and `/disclosures` page exist for the owner's enabled state.
- No deceptive patterns: `content:scan` rejects urgency/placeholder copy
  (`evidence/verify-fast.log`).

## CMP-4: Consent and tracking

- Cookieless first-party analytics: no non-essential cookies and no third-party requests
  before/without consent, proven per surface including with `Sec-GPC: 1`
  (`evidence/audit/privacy.log`).
- GPC honored; deletion and export flows live at `/privacy/my-data`
  (`tests/integration/gdpr-data-rights.test.ts` in `evidence/verify-fast.log`).

## CMP-5: Email compliance

- Double opt-in, suppression after unsubscribe, encrypted storage: `src/lib/waitlist.ts`
  ([PRIV-3], [PRIV-4], [SEC-7]) with unit coverage in `evidence/verify-fast.log`.
- SPF/DKIM/DMARC provider guidance documented for the owner (`OWNER_TODO.md`,
  `evidence/audit/a8-security.log` [AUD-SEC-12]).

## CMP-6: Licence and attribution

- `license:audit` green: 1132 packages, zero restricted licences (`evidence/verify-fast.log`).
- `THIRD_PARTY.md` complete; SBOM at `evidence/audit/sbom.cdx.json` ([AUD-SEC-8]).

## CMP-7: Safety-sensitive content

- `content:scan` (244 files) enforces tone rules: no fear marketing, no unsafe
  instructions, no verdict language, no leaked strings (`evidence/verify-fast.log`).

## CMP-8: Legal gating

- Enabling `enablePaidCheckout`/`enableExternalAds` without `docs/legal-review-signed.json`
  raises `legal_review_required`; the signed-file shape requires `signedBy` + `status:
  "signed"`. Unit-proven (`tests/unit/tooling.test.ts`); OWNER_TODO lists the exact steps.

## CMP-9: Accuracy of claims

- Cross-surface consistency + independent re-derivation green: database and content layer
  counts match, 100% slug alignment (`evidence/audit/consistency.log`); calculation proofs
  in `evidence/audit/calculation-examples.md` and `tests/unit/db6-math.test.ts`.

## CMP-10: Brand and ownership

- Publisher name, domain, contact placeholders flow from seeded `site_settings`; no
  product surface hard-codes them (seed-consistency + content scans in
  `evidence/verify-fast.log`); owner fill-in steps in `OWNER_TODO.md`.
