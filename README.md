# Independent Software Studio — Platform

A single Next.js application that is three things at once: the studio's public
website, an administration console for running it, and a machine-readable surface
for autonomous agents. One deployable, one database, zero required environment
variables.

## Quick start

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

That is the whole setup. On the first request the app creates its SQLite database
under `.data/`, applies migrations, and seeds the studio profile: nine projects
(eight public, one private draft), divisions, documentation, releases, roadmap
items, guides and an owner account. No API keys, no external services, no manual
seeding step.

### Signing in

The console lives at `/admin`. In development, `/admin/login` offers a one-click
owner sign-in backed by `POST /api/auth/dev-login`. Outside a development
environment that endpoint is refused unconditionally — production never honours
it, whatever the flags say.

To exercise the password and TOTP flows instead:

```bash
ALLOW_DEV_AUTO_LOGIN=false pnpm dev
```

and use the magic-link or password form; outbound mail is written to
`<DATA_DIR>/mailbox` and is readable at `/admin/dev-mailbox`.

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Development server with hot reload |
| `pnpm build` / `pnpm start` | Production build and serve |
| `pnpm typecheck` | `tsc --noEmit` across app, tools and tests |
| `pnpm lint` | ESLint (includes accessibility and hook rules) |
| `pnpm test` | Vitest with coverage |
| `pnpm test:e2e` | Playwright public-site suite (production server) |
| `pnpm test:e2e:admin` | Playwright admin suite (development server, isolated `DATA_DIR`) |
| `pnpm design:lint` | Enforces the design system: no banned libraries, no raw hex in components, radii/spacing vocabulary |
| `pnpm security:scan` | Secret, dependency and unsafe-pattern scan |
| `pnpm bundle:check` | Route-level JS budget check |
| `pnpm verify:fast` | The gate: typecheck, lint, unit and integration tests, design and security checks |
| `pnpm verify:browser` | Public and admin browser suites against real servers |
| `pnpm verify` | Everything, including a production build |
| `pnpm db:migrate` / `pnpm db:seed` | Apply migrations / reseed manually |
| `pnpm db:backup` / `pnpm db:restore` | Timestamped database backup / reversible restore |
| `pnpm keys:rotate` | Re-encrypt every envelope under a new master key |
| `pnpm ai:enrich` | Enrich one project (`--project <id>`) or all unenriched projects |
| `pnpm webhook:simulate:cli` | Send a signed sample webhook delivery |

## Deploying

```bash
docker compose up --build     # http://localhost:3000, state in the foundry-data volume
```

The image is multi-stage and runs as a non-root user; `DATA_DIR=/data` is the only
state, and `/api/health` is the health check. CI runs the fast tier on every push and
the full tier nightly (`.github/workflows/ci.yml`, `.github/workflows/audit-full.yml`).

Before a real deployment, read `OWNER_TODO.md`: the zero-env fallback secrets must be
rotated, and `pnpm db:backup` should be on a schedule. `RUNBOOK.md` has the restore,
rollback and rotation procedures.

## How it is put together

```
src/app/(public)/        public website routes
src/app/(admin)/         console routes and server actions
src/app/api/             REST API, MCP endpoint, webhooks, auth, media, telemetry
src/app/*.md, llms.txt   machine-readable twins of the HTML pages
src/app/.well-known/     agent discovery documents
src/lib/                 config, db, content services, auth, AI, adapters
tools/                   verification, linting, reporting and gate scripts
tests/                   unit, integration and browser suites
drizzle/                 SQL migrations (append-only)
```

Content flows one way: **database → `src/lib/content` → pages**. Pages never
import a driver. Adapters (KV, blob, mail, AI, GitHub) are selected by config and
fail loudly when misconfigured, except in tests and mocks.

Writes go through server actions or the REST API, both of which route through the
same service layer, so the audit log, revisions and human-approval staging cannot
be bypassed by choosing a different entry point.

## For agents

| Surface | Purpose |
| --- | --- |
| `/.well-known/agent.json` | Capability manifest: entry points, token costs, rate limits |
| `/.well-known/api-catalog` | RFC 9727 catalog pointing at OpenAPI and MCP |
| `/api/openapi.json` | OpenAPI 3.1 document for the REST API |
| `/api/mcp` (`/mcp`) | Model Context Protocol server |
| `/llms.txt` / `/llms-full.txt` | Directory map / complete markdown bundle |
| `/sitemap.md` | Semantic sitemap with token estimates |
| `/projects.md`, `/projects/[slug].md`, `/changelog.md`, `/roadmap.md` | Markdown twins |

Any public HTML page also answers `Accept: text/markdown` with the markdown twin,
so an agent can reuse a link it already has. Every machine-readable response
carries `X-Content-Token-Estimate` so a client can budget context before
downloading.

Scoped agent tokens (`fnd_live_…`) are minted in the console under
`/admin/tokens`. A token without the `auto_apply` scope cannot write directly:
its mutations are staged as proposals and wait for a human at `/admin/proposals`.

## Configuration

Everything has a working default; the app is not configurable until you decide to
configure it. The variables that matter in deployment:

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_BASE_URL` | `http://localhost:3000` | Canonical origin for absolute URLs, mail links and metadata |
| `DATA_DIR` | `.data` | SQLite database, KV documents, blob media, dev mailbox |
| `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` | unset | Use a hosted libSQL database instead of the local file |
| `SESSION_SECRET` | derived in development | Session token signing (at least 32 characters) |
| `MASTER_ENCRYPTION_KEY` | derived in development | 64 hex characters; AES-256-GCM key for TOTP secrets and encrypted AI settings |
| `ADMIN_EMAIL` | seeded owner address | The owner account the seed creates and dev sign-in uses |
| `ALLOW_DEV_AUTO_LOGIN` | `true` outside production | Permit the one-click dev sign-in; `false` disables it |

A fresh clone needs none of these. In production the process starts, but
`/api/health` reports `degraded` — and the report names the variable to set — while
live traffic would still be served on development-derived keys. That is deliberate:
a misconfigured deploy should be visible and remediable, not a boot failure that
pages someone at 3am.

## Verification

The gate is reproducible and offline:

```bash
pnpm verify:fast     # fast tier, no browser
pnpm verify          # adds production build and browser suites
```

Evidence for each gate run is written to `evidence/`, the requirement-by-requirement
status lives in `requirements.yml`, and architectural decisions with their
trade-offs are recorded in `DECISIONS.md`. `REPORT.md` — generated by `pnpm report` — summarises what is built, what is
proven, and what is honestly not done.

## Accessibility and privacy

The public site targets WCAG 2.2 AA: every control is keyboard reachable, status
is never conveyed by colour alone, motion respects `prefers-reduced-motion`, and
the theme is applied before first paint. Analytics are cookieless daily rollups —
no raw IPs, no cross-site identifiers, no per-visitor rows — and
`/privacy/my-data` describes exactly what is stored about a visitor.
