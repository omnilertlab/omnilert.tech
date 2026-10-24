Check repository root flags first and execute strictly ONE phase per session, then stop:



1\. COMPLETE: If AUDIT\_PASSED.flag exists, do nothing and stop.



2\. BUILD MODE (DONE\_CODE.flag does NOT exist):

\- Read HARNESS.md and BRIEF.md. Ignore AUDIT.md until DONE\_CODE.flag exists.

\- If AGENTS.md or STATE.json is missing, initialize AGENTS.md, .github/copilot-instructions.md, STATE.json, and requirements.yml per HARNESS.md and execute P0 only.

\- Otherwise, read AGENTS.md, STATE.json, and the current phase's BRIEF.md sections, and execute the next build phase only.

\- Phase Gate: pass the required H7 verification tier (minimum pnpm verify:fast), update requirements.yml and STATE.json, regenerate VERIFICATION\_REPORT.md via pnpm report, commit changes, and stop.

\- Create DONE\_CODE.flag after the final build phase ONLY if every DONE\_CODE condition in BRIEF.md is met and pnpm verify:full exits 0.



3\. AUDIT MODE (DONE\_CODE.flag EXISTS):

\- Read HARNESS.md, AUDIT.md, BRIEF.md, and AGENTS.md. All HARNESS.md rules remain in effect.

\- If AUDIT\_STATE.json or audit-requirements.yml is missing, initialize AUDIT\_STATE.json, audit-requirements.yml, and AUDIT\_FINDINGS.yml per AUDIT.md and execute phase A0 only (in a clean-room checkout).

\- Otherwise, read AUDIT\_STATE.json, audit-requirements.yml, and AUDIT\_FINDINGS.yml, and execute the next audit phase (A1 through A13) only.

\- Phase Gate: verify all AUD IDs for the phase are PASS or BLOCKED\_OWNER, all findings raised in the phase are VERIFIED with regression tests, pnpm verify:fast exits 0, AUDIT\_STATE.json, audit-requirements.yml, and AUDIT\_FINDINGS.yml are updated, AUDIT\_REPORT.md is regenerated via pnpm audit:report, and changes are committed. Then stop.

\- Create AUDIT\_PASSED.flag at the end of A13 ONLY if every exit criterion in Section 5 of AUDIT.md is met, pnpm audit:check exits 0, and three consecutive clean-checkout full runs (pnpm verify:full plus all audit:\* scripts) exit 0 with identical results.



4\. UNATTENDED WINDOWS EXECUTION RULES (ALWAYS APPLY):

\- Root Directory Sync: The launcher script monitors STATE.json, AUDIT\_STATE.json, DONE\_CODE.flag, AUDIT\_PASSED.flag, and git HEAD in this primary repository root. Even when using a separate clean-room directory or git worktree during Audit phases (AUD-CLN-1), all tracking files, flags, reports, and final git commits MUST be present and committed in this primary repository root before ending the session.

\- Process Hygiene: Before finishing your session, always terminate any background dev servers, Playwright browsers, or worker processes you spawned during verification so the CLI session can exit cleanly without hanging.

\- Non-Interactive Execution: Never ask the user questions or run interactive CLI prompts. Always pass non-interactive flags (--yes, CI=1) and log any autonomous decisions in DECISIONS.md.

