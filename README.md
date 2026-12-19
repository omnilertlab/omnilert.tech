<div align="center"><img src="public/icon.svg" alt="OmniLertLab logo" width="120" height="120" /><h1>OmniLertLab</h1><p><strong>Software that ships, documented in the open.</strong></p><p><a href="https://omnilert.tech"><img src="https://img.shields.io/badge/Live-omnilert.tech-10B981.svg" alt="Live: omnilert.tech" /></a> <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-App-0B0D12.svg" alt="Next.js app" /></a> <a href="#for-agents"><img src="https://img.shields.io/badge/Agents-OpenAPI_%2B_MCP-8B5CF6.svg" alt="Agents: OpenAPI and MCP" /></a></p><p><a href="https://omnilert.tech">Site</a> · <a href="https://omnilert.tech/mcp-doctor">MCP Doctor</a> · <a href="https://omnilert.tech/rattle">Rattle</a> · <a href="mailto:hi@omnilert.tech">Contact</a></p></div>

 

OmniLertLab is an independent software lab building production-minded web
platforms, APIs and tools — with the engineering record public. This repository
is the source behind the lab's official website, its administration console,
and its machine-readable surfaces for autonomous agents.

- **Live site:** <https://omnilert.tech>
- **Code:** <https://github.com/omnilertlab/omnilert.tech>
- **Contact:** <hi@omnilert.tech>
- **Founder:** Mehrshad Hamavandy — founder & software developer

One deployable, one database, zero required environment variables.

## What this is

This is a single Next.js application that is three things at once:

1. **The public website** — the lab's portfolio, documentation, changelog,
   roadmap and status pages at <https://omnilert.tech>.
2. **An administration console** (`/admin`) — for editing projects, docs,
   releases and roadmap entries, minting scoped agent tokens, and reviewing
   proposals, audit history and revisions.
3. **A machine-readable surface for agents** — OpenAPI, MCP, `llms.txt` and
   Markdown twins of every public page (see [For agents](#for-agents)).

Content flows one way: **database → `src/lib/content` → pages**. Pages never
import a driver. Writes go through server actions or the REST API, both of
which route through the same service layer, so the audit log, revisions and
human-approval staging cannot be bypassed by choosing a different entry
point.

## The work

Only real, verifiable work is listed. No invented metrics, testimonials,
stars, or links — where a number cannot be verified it is omitted, and where
a product is still in review or blocked, the README says so.

| Project | What it is | Status |
| --- | --- | --- |
| [Edge APIs](https://omnilert.tech/projects/edge-apis) | Compliance and validation APIs on Cloudflare Workers: sanctions screening, VAT/IBAN checks, paid via x402 micropayments or Polar subscription (Pro $15/mo, Ultra $49/mo) | Live |
| [MCP Trust Ledger](https://omnilert.tech/projects/mcp-trust-ledger) | A verified registry of MCP servers with a license-gated allow-list API and the `mcp-lock` CLI for CI — 24 verified servers, 277 tools pinned | Live |
| [Apify Actors](https://omnilert.tech/projects/apify-actors) | Nine public Apify Actors turning official sources (EU TED, OpenFDA, ClinicalTrials.gov, Federal Register, plus five more) into structured pay-per-event feeds | Live |
| [FoliaShop](https://omnilert.tech/projects/foliashop) | A transactional economy shop plugin for Folia servers — Lite free, Pro $14.99 one-time | In development |
| [QBX Toolkit](https://omnilert.tech/projects/qbx-toolkit) | A $24.99 developer toolkit for FiveM QBX roleplay servers; live Cfx.re asset (v1.0.1) with a published Tebex storefront | Beta |
| [Metaculus Forecasting](https://omnilert.tech/projects/metaculus-forecasting) | `VernalPendulum`, an autonomous forecaster on Metaculus — 165 live forecasts, 0 resolved, unranked, $0 projected | In development |
| [Fluenva LMS](https://omnilert.tech/projects/fluenva-lms) | A client learning management system: courses, carts, assignments, forums and certificates | In development |
| [OmniLertLab](https://omnilert.tech/projects/omnilert-lab) | This platform itself — the source behind this site | In development |

Honest statuses, in full:

- **FoliaShop Lite** is in review on Modrinth; its Hangar page has returned
  404 since 1 December 2026. **FoliaShop Pro** is pending review on
  BuiltByBit. No storefront link is listed until a listing is public and
  verifiable.
- **QBX Toolkit's** Tebex storefront is created and published and its order
  webhook is validated and active — but Submit for Review is still blocked on
  one item: the support-email confirmation, which Tebex has not sent despite
  repeated re-sends.
- **MCP Trust Ledger's** npm package (`@omnilertlab/mcp-lock`) is prepared but
  not yet published.
- **Apify Actors** report $0 revenue to date — the bottleneck is distribution,
  not the product.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15.5.28 (App Router), React 19 |
| Language | TypeScript, strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`) |
| Styling | Tailwind CSS v3, token-driven (see [Brand & design](#brand--design)) |
| Data | Drizzle ORM + libSQL (SQLite file in zero-env mode, Turso hosted libSQL in production) |
| Validation | zod on all API input; all user-supplied HTML/Markdown sanitized |
| Testing | Vitest (unit + integration), Playwright (browser + accessibility) |

## Brand & design

The site is built on the **ThoughtLab** design system:

- **Void-black canvas** (`#000000`) — dark-only; there is no light theme and
  no theme toggle.
- **One geometric sans** — Space Grotesk (self-hosted, vendored woff2, no CDN)
  for all UI and display type; **JetBrains Mono** (also self-hosted) for code
  and data only.
- **Crimson Signal `#fc1c46`** — the only chromatic object on the site, and
  reserved for the one primary action per view (plus the Shield logo mark).
  Never a background wash, badge, or status colour. Status semantics are
  monochrome: distinction by icon and label text, never by colour.
- **Frost `#ffffff`** display headings and button text; **Ash `#cccccc`**
  body and link text. Meta text uses an AA-safe `#8a8a8a` (the reference's
  graphite `#4c4c4c` is 2.45:1 on black and fails WCAG).
- **Weightless components** — transparent cards, pill buttons (9999px radius),
  hairline borders, zero elevation: no shadows, no gradients, no card fills
  anywhere.
- **The Shield** is the brand mark: a white shield/bell arch with a centre
  dot on black, monochrome, zero text.

Design rules are enforced mechanically: `pnpm design:lint` rejects banned
libraries (`three`, `@react-three/*`, `gsap`, `lenis`), raw hex colours in
components, and off-grid radii/spacing. The public site targets
**WCAG 2.2 AA** — keyboard-reachable controls, visible focus, status never
conveyed by colour alone, and motion that respects
`prefers-reduced-motion`.

## Getting started

```bash
pnpm install --frozen-lockfile
pnpm dev            # http://localhost:3000
```

That is the whole setup. On the first request the app creates its SQLite
database under `.data/`, applies migrations, and seeds the studio profile:
the eight real projects above, divisions, documentation, releases, roadmap
items, guides and an owner account. No API keys, no external services, no
manual seeding step.

> If `pnpm` is missing after a VM restart, reinstall it with
> `npm install -g pnpm@12.11.2`.

### Signing in

The console lives at `/admin`. In development, `/admin/login` offers a
one-click owner sign-in backed by `POST /api/auth/dev-login`. Outside a
development environment that endpoint is refused unconditionally — production
never honours it, whatever the flags say.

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
| `pnpm content:scan` | Content, brand and dependency hygiene scan |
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

## Deployment

**Production:** Vercel auto-deploys from `main`; DNS is on Cloudflare. The
canonical origin is <https://omnilert.tech> — no other site URL is used
anywhere in this project.

**Local container:**

```bash
docker compose up --build     # http://localhost:3000, state in the foundry-data volume
```

The image is multi-stage and runs as a non-root user; `DATA_DIR=/data` is the
only state, and `/api/health` is the health check. CI runs the fast tier on
every push and the full tier nightly (`.github/workflows/ci.yml`,
`.github/workflows/audit-full.yml`).

Before a real deployment, read `OWNER_TODO.md`: the zero-env fallback secrets
must be rotated, and `pnpm db:backup` should be on a schedule. `RUNBOOK.md`
has the restore, rollback and rotation procedures.

## Configuration

Everything has a working default; the app is not configurable until you decide
to configure it. The variables that matter in deployment:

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
`/api/health` reports `degraded` — and the report names the variable to set —
while live traffic would still be served on development-derived keys. That is
deliberate: a misconfigured deploy should be visible and remediable, not a
boot failure that pages someone at 3am.

Brand strings and the primary domain come from `site_settings` via the seed
module `src/lib/seed/*`; no product surface hard-codes them.

## Verification

The gate is reproducible and offline:

```bash
pnpm verify:fast     # fast tier, no browser
pnpm verify          # adds production build and browser suites
```

Evidence for each gate run is written to `evidence/`, the requirement-by-
requirement status lives in `requirements.yml`, and architectural decisions
with their trade-offs are recorded in `DECISIONS.md`. `VERIFICATION_REPORT.md`
— generated by `pnpm report` — summarises what is built, what is proven, and
what is honestly not done.

## Security posture

- **Strict nonce-based Content Security Policy** and full security headers on
  every response; no inline scripts or styles.
- **No cookies, no tracking.** Analytics are cookieless daily rollups — no
  raw IPs, no cross-site identifiers, no per-visitor rows — and
  `/privacy/my-data` describes exactly what is stored about a visitor.
- **Validated input everywhere:** zod on all API input, sanitized
  user-supplied HTML/Markdown, rate limits, audit history and revisioned
  data.
- **Secrets hygiene:** `pnpm security:scan` checks for leaked keys and unsafe
  patterns; fallback secrets are development-only and must be rotated before
  a real deployment (see `OWNER_TODO.md`).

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

Any public HTML page also answers `Accept: text/markdown` with the markdown
twin, so an agent can reuse a link it already has. Every machine-readable
response carries `X-Content-Token-Estimate` so a client can budget context
before downloading.

Scoped agent tokens (`fnd_live_…`) are minted in the console under
`/admin/tokens`. A token without the `auto_apply` scope cannot write directly:
its mutations are staged as proposals and wait for a human at
`/admin/proposals`.

## Contributing

Issues and pull requests are welcome on GitHub at
<https://github.com/omnilertlab/omnilert.tech>. Before opening a PR, run
`pnpm verify:fast` and make sure it passes; verification evidence goes under
`evidence/` with a timestamped log name. Read `AGENTS.md` first — it is the
operating contract for this repository (evidence and honesty rules, state
files, verification tiers, platform rules). Do not weaken, skip, or trivially
rewrite a test or verifier to make a gate pass.

## License

This repository does not currently carry a license file, so the code is not
licensed for reuse. If you want to use or build on any part of it, contact
<hi@omnilert.tech> first.
