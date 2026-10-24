=====================================================================

AUDIT.md - POST-BUILD AUDIT AND RELEASE GATE

An OmnilertLab engineering standard (omnilert.tech)

Read after DONE\_CODE.flag exists. HARNESS.md still applies in full; this file adds the audit protocol.

=====================================================================



SECTION 0. PURPOSE AND PREREQUISITES (PRE)

\[AUD-PRE-1] Purpose: independently re-test the finished product end to end (security, design, UI/UX, page loads, calculations and logic, accessibility, performance, SEO, content, compliance, operations), find every defect, fix it, prove the fix with a regression test, and only then release. The audit succeeds only when the exit criteria in Section 5 are met and AUDIT\_PASSED.flag is created.

\[AUD-PRE-2] Precondition: DONE\_CODE.flag exists in the repository root. If it does not, print "Build not complete: DONE\_CODE.flag is missing" in AUDIT\_STATE.json, do nothing else, and stop. Never create DONE\_CODE.flag yourself.

\[AUD-PRE-3] Scope: the product described in BRIEF.md. Derive the feature inventory from BRIEF.md itself (every page type, tool, form, endpoint, MCP tool, scheduled job, flag, email, config file, calculation, and policy page). Nothing in BRIEF.md is out of scope for the audit except items explicitly marked Tier B and left OFF; Tier B items are audited only to prove their flags default OFF and cannot be enabled without their prerequisites.

\[AUD-PRE-4] HARNESS.md rules apply unchanged: one phase per session (H2), evidence rule (H5), anti-cheating (H6), verification tiers and output hygiene (H7, H8), stuck rule (H9), missing owner assets (H10), source access (H11), environment (H14), secrets (H16), no invented data (H17).

\[AUD-PRE-5] You may change code, tests, tooling, and documentation to fix defects. You may NOT change BRIEF.md, lower any threshold, delete or weaken any existing test, or mark anything PASS without running its verifier in this session.

\[AUD-PRE-6] Independence mindset: every earlier PASS status, evidence file, and claim in VERIFICATION\_REPORT.md is an unverified claim until you reproduce it. Do not copy results from earlier sessions.

\[AUD-PRE-7] Environment: the owner works on Windows. Use cross-platform tooling (Node, Python, PowerShell, Playwright). Do not rely on bash-only commands. Long commands run in the background with output redirected to evidence/audit/\*.log and only summaries printed (H8).

\[AUD-PRE-8] If BRIEF.md contains an ambiguity or a flaw discovered during the audit (for example a statistically unsound rule or a contradiction), record it as a finding of type brief-defect, apply the most conservative safe behavior, log the decision in DECISIONS.md, and continue.



SECTION 1. AUDIT PRINCIPLES (PRN)

\[AUD-PRN-1] Clean room: audits run against a fresh checkout built from lockfiles with no caches, never against a developer working tree (see CLN).

\[AUD-PRN-2] Black box and white box: test each feature from the outside as a user or attacker would, and from the inside by reading code and data flows.

\[AUD-PRN-3] Breadth first, then depth: shallow checks on every page, route, endpoint, and cell; deep checks on stratified samples and on every high-risk item (calculations, privacy, money, admin).

\[AUD-PRN-4] Evidence: every PASS has a log, report, screenshot, or recorded output under evidence/audit/ with a timestamp and the commit hash.

\[AUD-PRN-5] Fix, then prove: every defect gets a finding record, a root-cause fix, a regression test that fails before the fix and passes after, and a re-run of the affected suites.

\[AUD-PRN-6] Determinism: fixed seeds, injected clocks, and recorded fixtures; any non-deterministic result is itself a defect.

\[AUD-PRN-7] Skepticism about tests: a green test that asserts nothing is worse than a missing test. Audit the tests (TQ) before trusting them.

\[AUD-PRN-8] Honesty: report what could not be verified (BLOCKED\_OWNER) with proof that the code path works under test doubles; never overstate.

\[AUD-PRN-9] Minimal, safe fixes: no unrelated refactors; small commits; Conventional Commits in the form "fix(audit): FND-012 short description".

\[AUD-PRN-10] Fail closed: when unsure whether something is safe, correct, or compliant, treat it as a defect until proven otherwise.



SECTION 2. STATE, IDS, SEVERITY, FINDINGS (STT)

\[AUD-STT-1] Create in A0 and maintain (only these tracking files): AUDIT\_STATE.json (phase, current task, next 3 actions, counts of open findings by severity, last full-run result, blockers), audit-requirements.yml (every AUD ID in this file with verifier, status TODO|PASS|FAIL|BLOCKED\_OWNER, evidence path, last\_run), AUDIT\_FINDINGS.yml (defect register), and the generated AUDIT\_REPORT.md (never hand-edited). Existing DECISIONS.md and OWNER\_TODO.md are reused.

\[AUD-STT-2] "pnpm audit:check" fails if any AUD ID is missing from audit-requirements.yml, any verifier does not exist, or any status is not PASS or BLOCKED\_OWNER at completion. "pnpm audit:report" regenerates AUDIT\_REPORT.md from the registry, findings, and evidence. Add both scripts in A0.

\[AUD-STT-3] Finding schema (AUDIT\_FINDINGS.yml): id (FND-001...), title, severity (S0 to S4), type (bug, security, accessibility, performance, design, ux, content, seo, compliance, data, ops, test-gap, brief-defect, docs), phase found, location (file, route, or component), requirement IDs affected, reproduction steps, expected versus actual, root cause, fix commit, regression test path, status (OPEN, FIXED, VERIFIED, WONTFIX-WITH-JUSTIFICATION), verified\_at.

\[AUD-STT-4] Severity: S0 blocker (wrong published number or percentile, exposure of private data or secrets, exploitable security flaw, legal or compliance violation, page or tool that fails to load or crashes, data corruption, publishing of unverified data); S1 critical (major user flow broken or misleading, accessibility failure that blocks a task, performance budget miss on a key page, admin protection weakness, broken money-path disclosure); S2 major (functional defect with a workaround, layout break on a supported viewport, missing required state or message, failing required test, broken internal link); S3 minor (small visual or copy defect, inconsistent formatting, non-blocking console warning); S4 polish (nice-to-have). WONTFIX is allowed only for S4 with a written justification.

\[AUD-STT-5] Phase gate: a phase ends only when all its AUD IDs are PASS or BLOCKED\_OWNER, every finding raised in the phase is VERIFIED, "pnpm verify:fast" is green, AUDIT\_STATE.json and the registry are updated, changes are committed, and AUDIT\_REPORT.md is regenerated. Then STOP; a fresh session starts the next phase.

\[AUD-STT-6] Any code change after a phase is signed off requires re-running verify:fast and the affected suites at once, and the final regression (A13) re-runs everything.



SECTION 3. TOOLING (TLS)

\[AUD-TLS-1] Install only as development dependencies (pnpm and pip), pinned by lockfiles, and record the choices in DECISIONS.md. Recommended (use equivalents if unavailable): coverage via Vitest (v8) and pytest-cov; mutation testing via Stryker (TypeScript) and mutmut or cosmic-ray (Python); Playwright with Chromium, Firefox, and WebKit; @axe-core/playwright; Lighthouse CI; autocannon or k6 for load; a link crawler (linkinator or a custom Playwright crawler); html-validate; stylelint; ESLint with security and import-boundary plugins; knip and madge for dead code and cycles; cspell and markdownlint; schemathesis for OpenAPI fuzzing; the MCP SDK client; gitleaks or detect-secrets (including history); pnpm audit, pip-audit, and osv-scanner; a licence checker; CycloneDX for SBOMs; a bundle analyzer; optional OWASP ZAP baseline scan if the owner's machine supports it.

\[AUD-TLS-2] Every tool invocation has a script in package.json under an "audit:" prefix (for example audit:coverage, audit:mutation, audit:crawl, audit:a11y, audit:perf, audit:load, audit:security, audit:links, audit:seo, audit:secrets, audit:sbom, audit:flaky, audit:chaos). A fresh clone must run each with one command.

\[AUD-TLS-3] Tools that cannot run on the owner's platform are replaced by equivalent scripts; the substitution and its coverage of the same checks are logged in DECISIONS.md.



SECTION 4. AUDIT PHASES



=== PHASE A0: PREFLIGHT, CLEAN-ROOM REBUILD, INVENTORY, TRACEABILITY (CLN, INV) ===

\[AUD-CLN-1] Create a clean checkout of the current commit in a new directory (git worktree or fresh clone). Install with frozen lockfiles (pnpm install --frozen-lockfile; pip install with hashes or pinned requirements), no cache reuse, no copied .env or build output.

\[AUD-CLN-2] Run build, typecheck, lint, and "pnpm verify:fast" in the clean checkout; all must pass without any file from the original working tree. Record the commit hash.

\[AUD-CLN-3] Reproducibility: run the production build twice; the published artifacts (HTML, JS, CSS, data shards, manifests) must be byte-identical except for documented timestamps; otherwise fix nondeterminism.

\[AUD-CLN-4] Environment inventory: list every environment variable and secret in .env.example versus code usage; each used variable is documented, validated at startup, and has a safe failure message; no variable is read but undocumented; no secret appears in the repo, history, build output, source maps, or logs.

\[AUD-CLN-5] Dependency inventory: lockfiles consistent with manifests; no unused or duplicate dependencies (knip, depcheck); licence audit passes; SBOM (CycloneDX) generated for JavaScript and Python to evidence/audit/sbom/.

\[AUD-CLN-6] Build output inspection: no source maps in production output (unless the brief requires them), no test routes, fixtures, debug flags, console.log of data, TODO or FIXME strings, or placeholder content in the bundle.

\[AUD-INV-1] Feature inventory: generate docs/audit/feature-inventory.md by reading BRIEF.md: every page type and URL pattern, tool and form field, API route, MCP tool, scheduled job, flag, email, config file, calculation or derived metric, policy and legal page, and admin function, each with the BRIEF IDs that define it.

\[AUD-INV-2] Traceability matrix: docs/audit/traceability.csv with one row per BRIEF ID: implementing files, tests, evidence path, status. "pnpm audit:check" verifies there is no BRIEF ID without at least one implementing file and one test or documented verifier.

\[AUD-INV-3] Orphan detection: list code and tests not linked to any BRIEF ID; justify or remove (dead code).

\[AUD-INV-4] Re-run "pnpm req:check" and "pnpm manifest:check" in the clean checkout; verify every evidence file referenced in requirements.yml exists, is non-empty, and has a timestamp; any stale or missing evidence resets that requirement to TODO for re-verification in later phases.

\[AUD-INV-5] Create audit-requirements.yml from this file and set up the audit scripts (STT-2 and TLS-2).



=== PHASE A1: TEST-SUITE QUALITY (TQ) ===

\[AUD-TQ-1] Coverage: measure line and branch coverage for TypeScript and Python; thresholds: branch coverage at least 90 percent for core pure logic modules (statistics, percentile, banding, geometry or formatting helpers, thresholds, cohort filters, derivations, geography fallback, validators) and line coverage at least 80 percent overall excluding generated code. Uncovered branches in core logic each get a test or a justification.

\[AUD-TQ-2] Mutation testing on core logic modules: mutation score at least 70 percent; every surviving mutant is either killed by a new test or documented as equivalent. Boundary-condition mutants (off-by-one, less-than versus less-than-or-equal, threshold constants) must all be killed.

\[AUD-TQ-3] Assertion density: static scan flags tests with no assertions, tests that only check "does not throw", snapshot tests without review, and tests that mock the unit under test; fix or replace each.

\[AUD-TQ-4] Positive and negative coverage: for every BRIEF ID with behavior, at least one positive test and one negative or edge test exist (traceability shows both).

\[AUD-TQ-5] Negative controls: re-run every negative-control fixture the build created (design-lint, privacy scan, content scan, SEO gates, threshold and suppression rules, admin token rejection); each must fail when the violation is present. Add missing negative controls for any verifier that has none.

\[AUD-TQ-6] Flakiness: run each automated suite (unit, integration, browser, accessibility, API, operations simulations) three times consecutively on the clean checkout; any inconsistent result is a defect to fix (never to retry away).

\[AUD-TQ-7] Test independence: tests pass in random order and in isolation; no shared mutable state; injected clocks; no reliance on network except marked live tests.

\[AUD-TQ-8] Cross-language parity: any logic implemented in both Python and TypeScript (for example quantiles, percentile, banding) passes a shared test-vector file with at least 500 vectors including edge cases; outputs identical.

\[AUD-TQ-9] Property-based tests for core math (random arrays, monotonicity, idempotence, symmetry, bounds) with at least 1,000 generated cases per property and recorded seeds.

\[AUD-TQ-10] Test data realism: golden fixtures are real or schema-correct samples, documented; no fixture is used in a production path (static scan).



=== PHASE A2: CODE AND ARCHITECTURE (COD) ===

\[AUD-COD-1] Static analysis: TypeScript strict with zero errors and zero "any" in core modules; ESLint with security rules; Python ruff and mypy clean; no ignored errors without a justified comment referencing a finding or decision.

\[AUD-COD-2] Architecture boundaries: import-boundary rules enforced; no circular dependencies (madge); no module reads data it should not (the web app never reads raw data); /shared schemas validate every published artifact in tests.

\[AUD-COD-3] Dead code and duplication: knip and a duplication scan; remove unused exports, files, and styles.

\[AUD-COD-4] Error handling review: every external call has timeout, retry with backoff and jitter, and typed error mapping; no empty catch blocks; user-facing errors are plain English with no stack traces or internals; every error path has a test.

\[AUD-COD-5] Input handling review: every public input (query params, bodies, headers, form fields, CLI args) validated by a schema with size limits and unknown-field rejection; list them in docs/audit/input-inventory.md.

\[AUD-COD-6] Configuration review: all config typed and validated at startup; invalid config fails fast with a clear message; no environment-specific logic hidden in components.

\[AUD-COD-7] Logging review: logs contain request ids, routes, status, durations; no personal data, user inputs, secrets, or request bodies; log levels consistent.

\[AUD-COD-8] Concurrency and idempotency review: scheduled jobs and webhooks are idempotent; double invocation produces identical state and no duplicate emails or counters; tests prove it.

\[AUD-COD-9] Numeric and text handling review: no floating-point equality on money or percentiles; rounding rules centralized and tested; locale-independent parsing and formatting; no string-built SQL or HTML; Unicode-safe slugs.

\[AUD-COD-10] Documentation accuracy: README, ARCHITECTURE, RUNBOOK, METHODOLOGY, and every module header match the code (verify by following them literally in the clean checkout); fix drift.



=== PHASE A3: DATA, CALCULATIONS, AND LOGIC (DAT) ===

\[AUD-DAT-1] Independent re-derivation: write a fresh, separate implementation (a different language path or a different algorithm, for example plain SQL or pandas versus the production code) of every published statistic class and derived metric in BRIEF.md and compare against production outputs for at least 100 randomly sampled published cells plus every cell at boundary thresholds; agreement within the tolerance defined in BRIEF.md (default 0.1 percent); every disagreement is a finding.

\[AUD-DAT-2] Boundary matrix: test thresholds exactly one below, at, and one above every limit in BRIEF.md (minimum sample sizes, band edges, size or coverage bands, display versus suppression, grade edges, price or value plausibility ranges, rate or window limits); results match the rules; suppressed cells never leak numbers through any surface.

\[AUD-DAT-3] Percentile and band logic: exhaustive tests for below minimum, at minimum, between points, ties, at maximum, above maximum, NaN, null, negative, zero, huge values, and floating-point near-misses; band labels at every boundary; monotonicity (higher value never yields a lower percentile).

\[AUD-DAT-4] Pipeline correctness: row counts at every filter stage reconcile (input equals kept plus each documented drop reason); no silent row loss; cohort definitions match COHORTS.md line by line; code tables derive from the official dictionary; recomputation from raw snapshots without network reproduces published artifacts exactly.

\[AUD-DAT-5] External validation: re-run every external validation gate from BRIEF.md and add two more independent plausibility checks per metric (published official totals, known ranges); document sources and dates.

\[AUD-DAT-6] Cross-surface consistency matrix: for at least 100 random cells, the same numbers must appear identically (after documented rounding) on the HTML page, JSON-LD, API response, MCP response, CSV or JSON download, share-image render parameters, OG image data, tool output, and any email; automated comparison script with zero tolerated mismatches.

\[AUD-DAT-7] Rounding and formatting: one documented rounding policy per quantity; check currency, percent, thousands separators, singular and plural wording ("1 policy" versus "2 policies"), very large and very small values, and consistency between charts, tables, and text.

\[AUD-DAT-8] Time-dependent logic: tests with injected clocks for month, year, and day boundaries, leap years, daylight-saving changes, time zones (UTC storage versus display), scheduled windows, monetization or email delays, and "latest data" selection; no logic depends on the machine's local time zone.

\[AUD-DAT-9] Geography and labels: every geography code maps to a name without gaps; fallback hierarchy behaves as specified for every level; slugs are unique, stable, lowercase, and URL-safe; special-character names handled; no label shows "undefined", "NaN", or a raw code.

\[AUD-DAT-10] Privacy of data products: re-run artifact scanners over every published file, page, API response, download, and email; verify no record-level, tract-level, coordinate, or identifying data appears; verify minimum cell sizes in every surface.

\[AUD-DAT-11] Calculator walkthrough: for each user-facing tool, compute at least 30 hand-checked examples (documented in docs/audit/calculation-examples.md) covering typical, edge, and hostile inputs and compare with the tool's output; the tool's explanatory text must match the actual calculation.

\[AUD-DAT-12] Data lifecycle: simulate publishing a new data version, a held version, a rollback, and a stale-data situation; confirm manifests, shards, pages, sitemaps, API, downloads, and the dashboard all switch consistently and no mixed-version state is ever served.



=== PHASE A4: FUNCTIONAL END-TO-END AND FULL SITE CRAWL (FUN) ===

\[AUD-FUN-1] Route inventory: build docs/audit/route-inventory.json from sitemaps, the router, navigation, footer links, and JSON-LD URLs; every route is classified (static, dynamic, API, admin, redirect) with its expected status.

\[AUD-FUN-2] Shallow crawl of every URL in every sitemap (all pages, not a sample) with controlled concurrency: expected status, content type, size, title present and unique, canonical correct, noindex flags correct, one H1, no console errors or warnings, no failed network requests, no CSP violation reports, no mixed content, no leaked placeholder strings (see Appendix A). Any failure is a finding.

\[AUD-FUN-3] Deep checks on stratified samples: for each dynamic page type, all pages if 300 or fewer; otherwise 300 pages: 100 seeded-random, 100 stratified by geography and grade, 50 smallest eligible samples, 50 largest, plus special-character names, longest titles, and maximum-length values. Deep checks include the Appendix A assertions, computed-number checks (AUD-DAT-6), layout geometry, and screenshots.

\[AUD-FUN-4] Tool and form exhaustion: for every tool and form, run the full input matrix: valid, boundary, invalid, empty, whitespace, very long, Unicode and right-to-left, paste with spaces and thousands separators, different decimal conventions, negative, zero, scientific notation, and the hostile corpus in Appendix B; verify the exact validation messages, focus handling, announced errors, no crashes, no unhandled rejections, and correct results.

\[AUD-FUN-5] State machine coverage: every tool state (initial, typing, validation error, loading, success, empty result, fallback result, suppressed result, network failure, offline) is reachable in tests and renders correctly; browser back, forward, refresh, deep links, and shared links restore the right state without exposing private inputs.

\[AUD-FUN-6] Redirects and errors: test non-canonical URL forms (case, trailing slash, double slash, encoded characters), removed or suppressed pages (404 with helpful content), invalid parameters, server errors (500 page), and rate-limit pages; verify status codes and that no sensitive details leak.

\[AUD-FUN-7] API conformance: schema-based fuzzing (schemathesis or equivalent) against the OpenAPI file; every endpoint, method, and error shape; HEAD and OPTIONS behavior; caching headers and ETag 304; CORS; rate limits; response parity with page data.

\[AUD-FUN-8] MCP conformance: using the MCP client SDK, call every tool with valid, invalid, and hostile inputs; verify schemas, errors, citations and as-of fields, suppression behavior, and that bodies are never logged.

\[AUD-FUN-9] Forms with email: run the newsletter or contact flows end to end against a test inbox or double: submission, confirmation, duplicate, expired token, unsubscribe, resubscribe, bounce handling, rate limits, and Turnstile failure; verify email content, headers, links, and plain-text alternative.

\[AUD-FUN-10] Scheduled jobs and webhooks: invoke every cron handler and webhook directly with injected clocks and fixtures; verify outputs, heartbeats, retries, idempotency, and alert emails.

\[AUD-FUN-11] Admin: every admin route and action tested with valid and invalid credentials, expired and wrong-audience tokens, missing CSRF, and role boundaries; every dashboard number reconciles with its source.

\[AUD-FUN-12] Feature flags: every flag tested in both states; flags that must default OFF are OFF in production builds; prerequisites that gate enabling are enforced.

\[AUD-FUN-13] Monetization paths: every slot renders only where allowed, with the required disclosure adjacent, correct labeling, correct redirect behavior and counters, and nothing inside forbidden zones; ads absent before consent and when disabled.

\[AUD-FUN-14] Sharing: generated images (all sizes), share URLs, and embeds checked for correct dimensions, legibility, correct data, absence of private inputs, correct file names, and download behavior.

\[AUD-FUN-15] Cross-browser: Chromium, Firefox, and WebKit run the complete functional suite; mobile emulations (small phone, large phone, tablet) run the tool and navigation suites; results identical.



=== PHASE A5: UI/UX AND DESIGN (UIX) ===

\[AUD-UIX-1] Design-system conformance: run design-lint; then audit computed styles in the browser across all page types (fonts, weights, radii, colors, spacing on the 4px grid, shadows and gradients absent); every deviation is a finding.

\[AUD-UIX-2] Visual matrix: Playwright screenshots of every page type and every tool state at 360x740, 390x844, 768x1024, 1024x768, 1280x800, 1440x900, and 1920x1080; assertions for no horizontal overflow, no clipped or overlapping elements (bounding boxes), no text truncation where not designed, images and charts rendered with non-zero size, fonts loaded, consistent spacing between sections.

\[AUD-UIX-3] Visual review: if you can view images, inspect every screenshot and record defects in docs/audit/visual-qa-log.md (alignment, hierarchy, contrast, density, consistency, awkward wrapping, orphaned words, broken charts); fix and re-capture; if you cannot view images, perform DOM-geometry and computed-style audits and state this limitation in the log.

\[AUD-UIX-4] Heuristic evaluation: score each page type and each tool against the ten usability heuristics (visibility of status, match with real world, user control, consistency, error prevention, recognition over recall, flexibility, minimalist design, error recovery, help); score 1 to 5 with notes in docs/audit/heuristics.md; average at least 4.0 and no heuristic below 3 for any page; fix everything below 4 where feasible and log the rest.

\[AUD-UIX-5] Task walkthroughs: automate the top user journeys derived from BRIEF.md (for example land on home, complete the main tool, understand the result, share it, find the methodology, subscribe, open a detail page); measure steps and time at 4G throttle; thresholds: first meaningful result within 4 interactions and 10 seconds from landing; no dead ends; clear next step on every result.

\[AUD-UIX-6] Microcopy and tone: review every string (including errors, empty states, tooltips, buttons, emails) for clarity, plain English, consistency of terms, correct disclaimers, and absence of banned words or verdict language defined in BRIEF.md; spelling and grammar via cspell and a manual read-through; fix inconsistencies (for example two names for the same concept).

\[AUD-UIX-7] State design: loading, empty, error, offline, and suppressed states exist for every data-driven component and are visually consistent, actionable, and accessible; no spinners without text; no layout jumps when states change (CLS under 0.05).

\[AUD-UIX-8] Responsive behavior: layouts reflow correctly at every breakpoint and at intermediate widths (sweep 320 to 1920 in 40px steps and assert no overflow); touch targets at least 44x44 CSS px (buttons and inputs at least 48px tall where the brief says so); forms usable with mobile keyboards (inputmode, autocomplete, autocapitalize attributes correct).

\[AUD-UIX-9] Typography rendering: fonts load with swap and size-adjusted fallbacks without layout shift; line lengths and line heights follow the design spec; tabular figures where specified; no text below minimum sizes.

\[AUD-UIX-10] Motion: every animation respects prefers-reduced-motion, runs under the specified durations, never blocks interaction, and has no flashing content; verify with motion enabled and reduced.

\[AUD-UIX-11] Media queries and user settings: test prefers-reduced-motion, prefers-color-scheme (if supported by the design), prefers-contrast, forced-colors, text-spacing overrides (WCAG 1.4.12), browser zoom 200 and 400 percent, and minimum font-size settings; nothing breaks.

\[AUD-UIX-12] Charts and graphics: every chart and signature graphic renders correctly for extreme values (0, 100, tiny, huge, missing), has an accessible table or text alternative, correct units and labels, and does not rely on color alone.

\[AUD-UIX-13] Emails and share images: render emails at 600px width in Playwright, check HTML validity, plain-text alternative, link correctness, alt text, and dark-mode safety; share images checked at pixel level for legibility, safe margins, and correct branding.

\[AUD-UIX-14] Brand and attribution: every page shows the required brand footer and attribution; naming, logo or wordmark usage, and parent-site link correct everywhere.

\[AUD-UIX-15] Consistency audit: spacing, button styles, form controls, link styles, table styles, and iconography are identical across pages; produce a component usage report and fix outliers.



=== PHASE A6: ACCESSIBILITY (A11) ===

\[AUD-A11-1] Automated: axe-core on every page type, every tool state, and every modal or banner with zero serious or critical violations and zero moderate violations unless justified; also run Lighthouse accessibility (at least 95) and a second engine (pa11y or equivalent) and reconcile differences.

\[AUD-A11-2] WCAG 2.2 AA manual checklist, each criterion recorded pass or fail with evidence in docs/audit/a11y-conformance.md, explicitly including: 1.3.5 input purpose, 1.4.3 and 1.4.11 contrast (computed for every token pair in use and for states: hover, focus, disabled, error), 1.4.10 reflow at 320px, 1.4.12 text spacing, 1.4.13 content on hover or focus, 2.1.1 keyboard, 2.1.2 no trap, 2.4.1 bypass blocks, 2.4.3 focus order, 2.4.7 focus visible, 2.4.11 focus not obscured, 2.5.7 dragging alternatives, 2.5.8 target size, 3.2.6 consistent help, 3.3.1 to 3.3.4 errors and labels, 3.3.7 redundant entry, 3.3.8 accessible authentication (admin), 4.1.2 name role value, 4.1.3 status messages.

\[AUD-A11-3] Keyboard-only: complete every user journey and every tool using only the keyboard; focus always visible and never lost; logical order; skip link works; modal and banner focus management; no keyboard traps; Escape and Enter behave predictably.

\[AUD-A11-4] Accessibility tree review: dump the accessibility tree for each page type and tool state; verify roles, names, states, landmarks, heading hierarchy, table headers and captions, list semantics, and live regions announce results and errors once, politely, and with the right content.

\[AUD-A11-5] Screen-reader plausibility: since a screen reader may not be available, verify announcements via accessibility-tree snapshots and aria-live observation scripts; document the limitation and any items requiring owner testing in OWNER\_TODO.md.

\[AUD-A11-6] Forms: visible labels, programmatic associations, descriptive error messages tied by aria-describedby, error summaries, input purpose attributes, no placeholder-only labels, required fields marked accessibly.

\[AUD-A11-7] SVG and charts: titles and descriptions or adjacent tables; no information by color alone; patterns or icons and text labels for categories; sufficient contrast for graphical objects.

\[AUD-A11-8] Content: language attributes, descriptive link text, no "click here", consistent navigation, readable reading level (Flesch reading ease at least 55 for guides and key copy).

\[AUD-A11-9] Accessibility statement is accurate versus the audit results and states known limitations honestly.



=== PHASE A7: PERFORMANCE AND SCALABILITY (PRF) ===

\[AUD-PRF-1] Lighthouse mobile (simulated 4G, 4x CPU slowdown) on every page type (three runs, median) and Lighthouse desktop on the home page and one page of each type; thresholds from BRIEF.md (default: performance at least 90, accessibility at least 95, best practices at least 95, SEO at least 95); LCP under 2.0s, CLS under 0.05, INP under 200ms, TTFB per brief.

\[AUD-PRF-2] Bundle audit: JavaScript, CSS, fonts, and image budgets from BRIEF.md met on every page type; analyze bundles for duplicated or unused code; code-split heavy components; verify caching headers (immutable for hashed assets, correct revalidation for HTML and data).

\[AUD-PRF-3] Data delivery: shard and artifact sizes within budget; verify gzip or brotli; verify the tool fetches only the shards it needs; verify no waterfalls longer than two requests for core tools.

\[AUD-PRF-4] Load tests: API at 50 requests per second for 60 seconds (p95 under the brief's limit, zero errors), a spike of 200 requests per second for 20 seconds (graceful degradation with 429 rather than errors), server-rendered pages at 25 requests per second for 60 seconds, results saved to evidence/audit/perf/.

\[AUD-PRF-5] Soak and leak tests: repeat the main tool interaction 500 times in a single browser session and run a 5-minute low-rate soak on the local server; heap growth, DOM node growth, and listener counts stay flat within 10 percent.

\[AUD-PRF-6] Stress inputs: very large inputs, maximum lengths, many rapid submissions, and slow network (3G) and offline conditions behave gracefully with clear messages.

\[AUD-PRF-7] Cache behavior: verify cold versus warm cache timings, cache-control and ETag correctness, no caching of private or admin responses, no cache poisoning through host or query variations, and correct vary headers.

\[AUD-PRF-8] Third-party impact: with ads and analytics test doubles enabled, verify CLS, main-thread blocking, and that consent gating prevents loading before consent.

\[AUD-PRF-9] Cost review: estimate request, storage, and email volumes versus the brief's budget and report headroom in docs/audit/perf-report.md.



=== PHASE A8: SECURITY AND PRIVACY (SEC) ===

\[AUD-SEC-1] Threat model: write docs/audit/threat-model.md (assets, actors, entry points, trust boundaries, STRIDE per component, mitigations, residual risks) and map controls to OWASP ASVS Level 2 requirements relevant to this product; every unmitigated threat is a finding.

\[AUD-SEC-2] Headers and transport: verify HSTS, CSP (strict, nonce-based, no unsafe-inline or unsafe-eval unless documented), X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame protections, COOP and CORP, cache-control on sensitive routes; CSP must not break any page (check violation reports across the crawl); TLS and redirects HTTP to HTTPS verified in staging or production if available.

\[AUD-SEC-3] Injection and XSS: run the hostile corpus (Appendix B) through every input, URL segment, query parameter, header, and form; check stored, reflected, and DOM XSS, HTML and attribute injection, JSON and JSON-LD injection, template and markdown injection, CSV and formula injection in downloads, email header injection, log injection, and unsafe innerHTML usage (static scan).

\[AUD-SEC-4] Server-side risks: SSRF (the Worker never fetches user-supplied URLs), open redirects (redirect endpoints validate targets), path traversal, prototype pollution (keys like \_\_proto\_\_ and constructor), ReDoS (static scan of regexes plus tests with pathological strings), request smuggling-style inputs, oversized bodies, unexpected methods, HTTP parameter pollution, host header and forwarded-header abuse, range requests.

\[AUD-SEC-5] Authentication and sessions (admin): token verification (signature, issuer, audience, expiry, not-before, algorithm confusion), JWKS handling and caching, missing or malformed tokens, replay, role checks on every admin route, CSRF protection on state-changing admin requests, audit logging, rate limiting on admin routes, dev-only token mode disabled in production builds (prove by building production and probing).

\[AUD-SEC-6] Abuse and rate limiting: verify limits per route group, bot protection on forms, email enumeration resistance on newsletter or account endpoints, signup flooding, API scraping behavior, and that limit responses leak nothing.

\[AUD-SEC-7] Secrets and configuration: secret scan across the full git history and build artifacts; confirm no secrets in client bundles or error pages; least-privilege scopes for tokens; environment bindings only; .env ignored; CI secrets not echoed.

\[AUD-SEC-8] Supply chain: dependency vulnerability scans (pnpm audit, pip-audit, osv-scanner) with zero high or critical; lockfile integrity; pinned GitHub Actions by commit SHA; minimal workflow permissions; no postinstall scripts from untrusted packages without review; licence audit; SBOM stored.

\[AUD-SEC-9] Cloud configuration review: Worker and storage bindings follow least privilege; public buckets expose only public artifacts; private prefixes are not publicly readable (probe); KV keys use validated prefixes and hashed identifiers; no wildcard CORS on state-changing routes; scheduled triggers authenticated.

\[AUD-SEC-10] Data protection and privacy: build a data-flow inventory (what is collected, where stored, retention, deletion path, processors); compare to the privacy policy; test consent gating (no non-essential cookies, scripts, or network calls before consent; Global Privacy Control honored); verify that user inputs never leave the browser except as the brief allows (network capture assertions on every tool); verify deletion and unsubscribe flows actually delete or suppress data.

\[AUD-SEC-11] Information leakage: error pages, 404 and 500 bodies, headers (server and version banners), robots.txt, sitemaps, source maps, API error details, admin discoverability, debug endpoints, and directory listings reveal nothing sensitive.

\[AUD-SEC-12] Email and domain security: SPF, DKIM, and DMARC guidance documented and testable with the provider; unsubscribe and header correctness; no user-controlled content in headers; links use HTTPS and tracking is minimal.

\[AUD-SEC-13] Dynamic scan: run OWASP ZAP baseline (or an equivalent custom probe suite) against the staging or local deployment; triage every alert; fix or document false positives.

\[AUD-SEC-14] Clickjacking, CSRF, and cache attacks: verify framing policy, SameSite cookie behavior if any cookies exist, cache deception and cache poisoning probes on dynamic routes.

\[AUD-SEC-15] Write docs/audit/security-assessment.md summarizing methods, findings, fixes, residual risks, and owner actions.



=== PHASE A9: SEO AND CONTENT (SEO) ===

\[AUD-SEO-1] Full crawl metrics: titles and descriptions present, unique, within length limits; one H1; heading hierarchy; canonical self-reference; no redirect chains over one hop; no soft 404s; no orphan pages; click depth of 4 or less for all indexable pages; internal link graph report in docs/audit/seo-report.md.

\[AUD-SEO-2] Sitemaps: every sitemap URL returns 200 and is indexable; every indexable page is in a sitemap (when eligible); segment size limits; lastmod correct; wave-release schedule (if specified) enforced; robots.txt consistent with sitemaps and noindex rules.

\[AUD-SEO-3] Structured data: validate every JSON-LD block (syntax, required properties, URL correctness, no unrelated claims, FAQ content visible on page); no markup for hidden or absent content.

\[AUD-SEO-4] Duplicate and thin content: recompute the similarity matrix per page type; confirm thresholds from BRIEF.md; scan for boilerplate-heavy pages; confirm each indexable page has the required minimum number of distinct data facts.

\[AUD-SEO-5] Content accuracy: for every guide and static claim, trace each factual statement and number to a citation or data reference; verify each cited URL returns success and the cited page still supports the claim (record as-checked date); no copied text beyond the brief's quote limit (similarity check against the fetched sources).

\[AUD-SEO-6] Language quality: spelling and grammar pass (cspell plus read-through); consistent terminology; reading ease thresholds met; no banned phrases or verdict language; consistent number formatting and capitalization.

\[AUD-SEO-7] Social metadata: Open Graph and Twitter tags present and correct; share images load, have correct dimensions and alt text.

\[AUD-SEO-8] Indexation hygiene: noindex applied to private, result, parameterized, admin, and suppressed pages; no indexable duplicates through parameters or case or slash variants; hreflang absent unless needed.

\[AUD-SEO-9] Technical SEO: HTTP status behavior for removed pages, correct 301s, correct caching of sitemaps, valid robots.txt syntax, mobile-friendly viewport, and Core Web Vitals within targets.

\[AUD-SEO-10] Content completeness: all required policy and methodology pages exist, are accurate relative to the product's real behavior, and are linked in the footer.



=== PHASE A10: COMPLIANCE AND POLICY CONFORMANCE (CMP) ===

\[AUD-CMP-1] DO NOT conformance: for every item in the brief's "DO NOT" section, produce proof (test, scan, or inspection) that the product does not violate it; record in docs/audit/compliance-matrix.md with evidence paths.

\[AUD-CMP-2] Disclaimer matrix: for every page type and tool, verify the required disclaimers appear, are visible without interaction, and are accurate; verify wording matches the brief's required text where specified.

\[AUD-CMP-3] Disclosure and labeling: every monetized element carries the correct label and adjacent disclosure; sponsored and affiliate relationships are disclosed on the disclosures page; no deceptive patterns (fake urgency, hidden costs, disguised ads); official consumer-protection links appear where required.

\[AUD-CMP-4] Consent and tracking: compare actual network and storage behavior (cookies, local storage, third-party calls) before consent, after consent, and after withdrawal with the cookie policy; verify Global Privacy Control; verify consent banner accessibility and persistence.

\[AUD-CMP-5] Email compliance: unsubscribe, sender identification placeholders, double opt-in, suppression after unsubscribe, bounce and complaint handling, and retention behavior.

\[AUD-CMP-6] Licence and attribution: verify every dataset, font, library, and image licence and required attribution text appears where required (footers, data pages, downloads); THIRD\_PARTY.md complete and accurate; no restricted-licence components bundled.

\[AUD-CMP-7] Safety-sensitive content: verify tone and safety rules from the brief (for example emergency banners, no fear marketing, no unsafe instructions) with a content scan and manual review.

\[AUD-CMP-8] Legal-gating: every flag that requires a legal review file cannot be enabled without it (prove by attempting to enable); the legal-review template and OWNER\_TODO items are complete and unambiguous.

\[AUD-CMP-9] Accuracy of claims: every product claim on the site (for example "real prices", counts of records, update cadence, coverage) is verified against the data and the pipeline.

\[AUD-CMP-10] Brand and ownership: publisher name, parent site references, copyright lines, and contact placeholders are consistent and ready for the owner to fill.



=== PHASE A11: OPERATIONS AND RESILIENCE (OPS) ===

\[AUD-OPS-1] Chaos scenarios (Appendix D) executed in test or staging: each triggers the specified alerting, leaves production serving the last good state, and recovers cleanly.

\[AUD-OPS-2] Backup and restore: perform a full restore drill into a clean environment from the latest backup; verify data integrity (hashes), site behavior, and time to restore; document in the runbook.

\[AUD-OPS-3] Rollback: rehearse rollback of a bad data release and of a bad code deploy; verify state consistency across site, API, sitemap, downloads, and dashboard.

\[AUD-OPS-4] Schedules: validate every cron expression and next-run times; simulate missed runs and delayed upstream data; heartbeat and alert thresholds fire correctly.

\[AUD-OPS-5] Alerting: every alert path sends an email (test double) with actionable content, rate limits, and no sensitive data; test alert storms are throttled.

\[AUD-OPS-6] Runbook walkthrough: follow RUNBOOK.md literally on a clean environment for every documented procedure (trigger a refresh, approve a held release, rollback, restore, rotate a secret, change a threshold, enable a flag); fix any step that does not work as written.

\[AUD-OPS-7] Deployment pipeline: staging to production promotion, environment parity, configuration validation at deploy time, post-deploy smoke tests with automatic rollback on failure, and zero-downtime behavior.

\[AUD-OPS-8] Observability: logs and counters allow diagnosing each failure scenario without personal data; dashboards show accurate heartbeat and job status; error-rate alert tested.

\[AUD-OPS-9] Capacity and cost: verify cost estimates and guards; simulate quota exhaustion of storage, KV, or email and confirm graceful behavior.

\[AUD-OPS-10] Owner readiness: OWNER\_TODO.md is complete, ordered, unambiguous, and tested by performing each step in a dry run where possible; first-production-run procedure verified.



=== PHASE A12: LIVE AND INTEGRATION VERIFICATION (LIV) ===

\[AUD-LIV-1] If Cloudflare and other credentials exist: deploy to staging, then production; run the complete smoke suite plus the privacy and security probes against the deployed URLs; verify DNS, TLS, headers, caching, Access protection, email delivery, newsletter flow with a real inbox, redirects, sitemaps, robots, analytics counters, and ad or consent behavior if enabled.

\[AUD-LIV-2] Live data: run the real data pipeline end to end (download, validate, publish) and re-verify a stratified sample of published cells against the raw data.

\[AUD-LIV-3] Third-party integrations: verify each integration with a real or sandbox account where available (email provider webhooks, bot protection, ad network scripts, affiliate redirects).

\[AUD-LIV-4] If credentials do not exist: mark each live item BLOCKED\_OWNER, prove the code path with test doubles, ensure "pnpm verify:live" is ready and documented, and list exact owner steps.

\[AUD-LIV-5] Search-readiness: verify that Search Console and Bing verification files or tags are ready, sitemaps are submitted per instructions, and no staging URL is indexable.



=== PHASE A13: FINAL REGRESSION AND RELEASE GATE (REG) ===

\[AUD-REG-1] From a fresh clean checkout of the final commit, run the complete "pnpm verify:full" and every audit script (coverage, mutation on core logic, crawl, accessibility, performance, load, security, links, SEO, secrets, SBOM, flaky, chaos). All must pass.

\[AUD-REG-2] Repeat the entire suite three consecutive times; results must be identical and green; any difference is a defect.

\[AUD-REG-3] Compare final metrics against the A0 baseline (coverage, bundle sizes, Lighthouse scores, finding counts) and explain regressions.

\[AUD-REG-4] Verify zero open findings of severity S0 to S3, and S4 findings are either fixed or documented in AUDIT\_REPORT.md.

\[AUD-REG-5] Re-verify the cross-surface consistency matrix and the independent re-derivation on a new random sample of at least 100 cells (different seed).

\[AUD-REG-6] Re-run the DONE\_CODE conditions from BRIEF.md and confirm each still holds.

\[AUD-REG-7] Generate final artifacts: AUDIT\_REPORT.md, docs/audit/\* reports, SBOM, licence report, release notes (docs/release-notes.md), build hash manifest, and a git tag "release-candidate" at the audited commit.

\[AUD-REG-8] Write the owner-facing summary (plain English): what was tested and how, counts of checks, defects found and fixed by severity, residual risks, BLOCKED\_OWNER items with exact next steps, and instructions to run "pnpm verify:live" and the first production release.

\[AUD-REG-9] Only then create AUDIT\_PASSED.flag.



SECTION 5. EXIT CRITERIA (EXT)

\[AUD-EXT-1] audit-requirements.yml: every AUD ID is PASS, or BLOCKED\_OWNER with its code path proven by tests.

\[AUD-EXT-2] AUDIT\_FINDINGS.yml: zero OPEN or FIXED (unverified) findings of severity S0 to S3; every finding has a regression test and a verified fix.

\[AUD-EXT-3] Three consecutive clean-checkout full runs are green and identical; no flaky tests.

\[AUD-EXT-4] Coverage, mutation, accessibility, performance, security, SEO, and compliance thresholds in this file and BRIEF.md are met on the final commit.

\[AUD-EXT-5] No secrets in the repository, history, or build output; dependency scans clean of high and critical issues; licence audit clean.

\[AUD-EXT-6] All BRIEF IDs remain PASS or BLOCKED\_OWNER after the audit; no BRIEF requirement was weakened.

\[AUD-EXT-7] AUDIT\_REPORT.md and all docs/audit reports exist, are current, and match the final commit hash.



SECTION 6. DELIVERABLES (DLV)

\[AUD-DLV-1] Root: AUDIT\_STATE.json, audit-requirements.yml, AUDIT\_FINDINGS.yml, AUDIT\_REPORT.md (generated), AUDIT\_PASSED.flag (only at the end).

\[AUD-DLV-2] docs/audit/: feature-inventory.md, traceability.csv, route-inventory.json, input-inventory.md, calculation-examples.md, visual-qa-log.md, heuristics.md, a11y-conformance.md, perf-report.md, threat-model.md, security-assessment.md, seo-report.md, compliance-matrix.md, ops-resilience-report.md, release-notes.md.

\[AUD-DLV-3] evidence/audit/: logs, screenshots, crawl results, Lighthouse reports, load-test results, SBOM, scan outputs, chaos-run logs, restore-drill logs, each timestamped with the commit hash.

\[AUD-DLV-4] package.json scripts for every audit tool (TLS-2) and CI workflow audit-full.yml (manual trigger) that runs the clean-checkout audit.



SECTION 7. DO NOT (DNA)

\[AUD-DNA-1] Do not create AUDIT\_PASSED.flag until every exit criterion is met and verified in this session.

\[AUD-DNA-2] Do not edit BRIEF.md, weaken or delete tests, lower thresholds, or special-case code to satisfy a test.

\[AUD-DNA-3] Do not mark a requirement PASS from memory or from earlier sessions; re-run the verifier.

\[AUD-DNA-4] Do not fix symptoms without root cause and a regression test.

\[AUD-DNA-5] Do not copy results between runs; every number in reports comes from the final commit's evidence.

\[AUD-DNA-6] Do not paste large logs into the chat; summarize and point to evidence files.

\[AUD-DNA-7] Do not hide failures by retrying; retries are allowed only for documented network-dependent live tests and must be logged.

\[AUD-DNA-8] Do not introduce new features during the audit; only fix, test, document, and harden.

\[AUD-DNA-9] Do not commit secrets, large binary evidence, or personal data; keep heavy artifacts out of git (store hashes and summaries).

\[AUD-DNA-10] Do not claim accessibility, security, or performance results that the tools did not produce.



APPENDIX A. PAGE-LEVEL ASSERTIONS (apply to every crawled page)

A1 HTTP status as expected; content type correct; response size under budget; compression enabled.

A2 One H1; title and meta description present, unique, and within limits; canonical present and correct; robots meta correct; lang attribute; viewport meta; charset.

A3 No console errors or warnings; no unhandled promise rejections; no failed requests; no mixed content; no CSP violation reports.

A4 No leaked strings: "undefined", "NaN", "null", "Infinity", "\[object Object]", "TODO", "FIXME", "lorem", "{{", "}}", "%s", "$$", raw JSON, empty parentheses, double spaces, doubled punctuation, "0 policies" or equivalent nonsense counts, negative counts, or dates in the wrong format.

A5 Images and SVGs: dimensions set, alt text correct (empty alt only for decorative), no broken images; fonts loaded (document.fonts check); no invisible text during load beyond the swap period.

A6 Links: internal links resolve with 200 and no chains; external links resolve (HEAD with fallback GET) or are on a documented allowlist; rel attributes correct (sponsored, noopener, noreferrer); link text meaningful.

A7 Layout: no horizontal scroll at 320, 360, 768, 1280, 1440; no overlapping or clipped elements; consistent spacing; footer present with the required attribution and policy links.

A8 Accessibility smoke: axe clean; focusable elements have visible focus; interactive elements have accessible names; landmarks present; skip link works.

A9 Structured data present where specified, valid, and consistent with visible content.

A10 Brand and disclaimers: required disclaimer blocks present where specified for the page type; monetized elements labeled; data attribution present on data pages.



APPENDIX B. HOSTILE AND EDGE INPUT CORPUS (use on every input, parameter, header, and body field)

B1 Empty, single space, only whitespace, leading and trailing whitespace, tabs, newlines, CRLF sequences.

B2 Lengths: 1, 255, 256, 1,000, 10,000, and 1,000,000 characters (where allowed by size limits, verify rejection).

B3 Numbers: 0, -0, -1, 1, 0.1, 0.30000000000000004, 1e3, 1e-3, 1e309, NaN, Infinity, -Infinity, 007, 1,234.56, 1.234,56, 1 234, 12.345.678, +5, trailing letters, currency symbols, percent signs, and boundary values minus one, equal, plus one for every documented limit.

B4 Unicode: emoji, combining marks, right-to-left text, zero-width characters, homoglyphs, full-width digits, non-Latin digits, invalid UTF-8 sequences, null bytes.

B5 Injection: SQL (' OR 1=1 --), NoSQL ({"$ne":null}), command (; ls, | whoami), template ({{7\*7}}, ${7\*7}), LDAP, XPath, header injection (%0d%0a), log injection (newline plus fake log line), CSV formulas (=cmd|' /C calc'!A0, +, -, @ prefixes).

B6 XSS: script tags, event handlers, javascript: URLs, SVG and MathML payloads, attribute-breaking quotes, template literal breaks, JSON breaking quotes, HTML comments, mutation XSS patterns, DOM clobbering names.

B7 Paths and URLs: ../ sequences, encoded and double-encoded variants, absolute URLs, protocol-relative URLs, backslashes, very long URLs, repeated slashes, case variants, trailing dots, fragment and query confusion.

B8 Object keys and structures: \_\_proto\_\_, constructor, prototype, deeply nested JSON (depth 1,000), huge arrays, duplicate keys, unexpected types (array instead of string), missing required fields, extra fields.

B9 Parameters: duplicate parameters, array notation, case variations, missing values, extremely many parameters.

B10 Dates and times: leap days, month ends, DST transitions, year 1970, year 2038, year 9999, invalid dates, time zones.



APPENDIX C. HTTP PROBE LIST (every route class)

C1 Methods: GET, HEAD, OPTIONS, POST, PUT, PATCH, DELETE, TRACE, CONNECT where reachable; unexpected methods return 405 or 404 with correct Allow headers and no stack traces.

C2 Bodies: missing content type, wrong content type, malformed JSON, oversized body, compressed body, chunked bodies; rejected cleanly with problem+json.

C3 Headers: forged X-Forwarded-For, X-Forwarded-Host, Host, Origin, Referer, Accept variants, Accept-Language, If-None-Match, Range, very long header values.

C4 Caching: ETag and 304 behavior, cache-control on each route class, no caching of private responses, vary behavior, stale-while-revalidate correctness.

C5 Redirects and normalization: case, trailing slash, duplicate slashes, encoded characters, index file variants, uppercase file extensions.

C6 Error behavior: 404, 405, 413, 414, 429, 500, 503 bodies are branded, helpful, and non-leaking.



APPENDIX D. CHAOS AND FAILURE SCENARIOS (test or staging)

D1 Upstream data host unavailable, slow, returning HTML instead of data, truncated files, changed schema, duplicated rows, shifted columns, huge file.

D2 Corrupted or partial published artifact; wrong manifest hash; manifest pointing to a missing shard; mixed versions in cache.

D3 Object storage unavailable or slow; key-value store unavailable; analytics store unavailable; email provider returning errors or rate limits; bot-protection service unavailable.

D4 Expired, wrong, or missing admin tokens; JWKS fetch failure; clock skew of plus and minus 10 minutes.

D5 Cron double-fire, missed fire, overlapping runs, run during an in-progress publish.

D6 Quota exhaustion (requests, storage, email), cost-guard triggers.

D7 Partial deployment (new code with old data and old code with new data) and rollback in each direction.

D8 DNS or certificate failure rehearsal (documentation and monitoring checks).

Each scenario: expected behavior, expected alert, expected user experience; record actual versus expected and fix gaps.



APPENDIX E. HEURISTIC EVALUATION PROMPTS (score 1 to 5 per page type and tool)

E1 Does the page always show what is happening (loading, results, errors, data date)?

E2 Does the language match what a non-expert would say, with no jargon and no verdict words?

E3 Can users undo, edit, or restart easily, and can they share or return without losing work?

E4 Are patterns, labels, and behaviors consistent across the product?

E5 Does the design prevent mistakes (input formats, helpful defaults, validation before submission)?

E6 Are options and next steps visible without remembering earlier screens?

E7 Does the product serve both first-time and repeat users efficiently (shortcuts, saved selections where allowed)?

E8 Is every element necessary and the hierarchy clear (no clutter, clear primary action)?

E9 Do error messages explain the problem and the fix in plain language?

E10 Is help available in context (definitions, methodology links, examples) without leaving the task?



APPENDIX F. CROSS-SURFACE CONSISTENCY MATRIX (template)

For each sampled cell, record the value shown on: page headline, page table, chart table, JSON-LD, API response, MCP response, download file, tool output (same inputs), share-image parameters, Open Graph data, and email (if any). Columns: cell id, surface, displayed value, raw value, rounding rule, match yes or no. Zero mismatches allowed; each mismatch becomes a finding with severity S0 if numeric.

