# OmnilertLab — Autonomous Build & Verification Harness

You are building **OmnilertLab**, a complete, production-quality full-stack web platform.
Always read and obey these files as your source of truth:
1. `SPEC.md` — Authoritative for the `/omnilert` organization hub, architecture, security, storage, webhooks, and design rules.
2. `README.md` — Authoritative for full-stack feature checklist, API surface, and developer setup.
3. `PROJECT_DETAILS.md` — Authoritative for the `/` creative portfolio surface and brand identity.
4. `PLAN.md` — Authoritative for phased build order, file tree, data contracts, and Windows commands.
5. `DECISIONS.md` — Pre-resolved conflicts and architectural defaults (do not pause to ask the user; apply these defaults and record any implementation additions here).

## Non-Negotiable Engineering Rules
- **Zero-Environment Startup**: `npm install && npm run dev` and `npm run build` MUST succeed with zero `.env` variables configured. GitHub and AI subsystems independently select live or mock mode based on credential presence.
- **Two Distinct Surfaces, One Shared Token System**:
  - **Portfolio (`/`)**: Preserve WebGL/Three.js hero, GSAP + Lenis smooth motion, custom cursor, grain overlay, Bebas Neue display typography, interactive terminal, GitHub stats/contribution graph, and dual-mode AI/Telegram chat widget.
  - **Hub (`/omnilert` and `/omnilert/**`)**: 12-column Swiss grid, monochrome light/dark themes, Geist Sans & Geist Mono typography, responsive bento cards, restrained motion, keyboard-accessible navigation (`Cmd/Ctrl+K`), glass effects strictly limited to navigation and modal overlays. **Exclude Three.js, GSAP, Lenis, custom cursors, grain, loading screens, and Bebas Neue on all `/omnilert` routes.**
- **Storage Abstraction**: Implement `memory`, `file` (Windows-safe `.data/` paths via `node:path`), and `upstash` behind a single `StorageDriver` interface.
- **Webhooks**: Verify `x-hub-signature-256` with HMAC-SHA256 (`crypto.timingSafeEqual`) and enforce idempotency via `x-github-delivery` keys stored in the storage driver.
- **AI Enrichment**: Cached, multi-provider (`anthropic`, `openai`, `groq`, and built-in `mock`) with deterministic schema-validated fallbacks.
- **Security**: Strict SVG and Markdown sanitization, server-only secrets, Zod-validated public API inputs, security headers, and rate limiting.
- **Windows Compatibility**: Every script, file path, and command must work natively in Windows PowerShell and `cmd.exe`. Use `node:path` (`path.join`, `path.resolve`) everywhere; never use Unix-only shell commands (`rm -rf`, `FOO=bar cmd`) in `package.json`.
- **No Stubs**: Every route, storage driver, caching layer, UI interaction state (`hover`, `focus-visible`, `loading`, `empty`, `error`), and test suite required by `SPEC.md` and `README.md` must be completely implemented.
# Agent Harness Tool Routing Rules

1. **Symbol Navigation First (`serena-lsp`):**
   - NEVER read entire files over 300 lines just to find a function or class.
   - ALWAYS call `find_symbol` and `find_referencing_symbols` via Serena first to locate exact AST definitions and call sites.

2. **External Repo Comprehension (`repomix`):**
   - When inspecting external libraries or unfamiliar sub-packages, run `repomix-estimate` first, then `repomix` with compression enabled.

3. **Non-Blocking Dev Servers (`desktop-commander`):**
   - NEVER run long-lived watchers (`npm run dev`, `farm dev`) in the standard blocking terminal tool.
   - ALWAYS spawn and monitor background processes using `desktop-commander`.

4. **Live Docs Verification (`context7` & `farmjs-docs`):**
   - Before writing Farm.js, GSAP, Lenis, or Next.js code, query `farmjs-docs` or `context7` to verify current API signatures.

5. **Pre-Completion Security & Visual Gate (`semgrep-security` & `playwright`):**
   - Before marking any task complete, scan modified files with `semgrep-security` and verify UI changes via `playwright` + `/jury`.