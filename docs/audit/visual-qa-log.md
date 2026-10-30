# Visual QA Log ([AUD-UIX-3], [AUD-DLV-2])

## Limitation, stated as AUDIT.md requires

This session did not read the captured PNG screenshots image by image. Instead it ran the
DOM-geometry, computed-style and accessibility audits AUDIT.md names as the substitute, and
records that limitation here rather than claiming a screenshot review that did not happen.
Every statement below is reproducible from `evidence/verify-browser.log` and the specs named
with it; nothing is inferred from a picture.

## Matrix exercised

Seven Playwright projects x nine public routes = 63 viewport/route combinations, plus the
admin console suite against its own data directory.

| Project | Viewport |
|---|---|
| mobile-360 | 360x740 |
| phone-390 | 390x844 |
| tablet-768 | 768x1024 |
| laptop-1280 | 1280x800 |
| desktop-1440 | 1440x900 |
| wide-1920 | 1920x1080 |
| reduced-motion | 1440x900 with prefers-reduced-motion: reduce |

Routes: `/`, `/projects`, `/projects/chronicle-db`, `/changelog`, `/roadmap`, `/docs`, `/about`,
`/status` (a11y-and-responsive.spec.ts), plus the console surfaces driven by
public-and-admin.spec.ts and the tool states driven by p7-surfaces.spec.ts.

## Checks performed and their results

| Check | Assertion | Result |
|---|---|---|
| No horizontal overflow | `document.documentElement.scrollWidth - clientWidth` at every combination | 0 px at all 63 combinations |
| No serious or critical axe violation | axe-core run per route, filtered to serious + critical | 0 violations at all 63 combinations |
| Keyboard reachability | Tab once from the top focuses the skip link; Enter lands on `#main` | passes on every route |
| Visible focus indicator | computed `outline-style`, `outline-width` and `box-shadow` of the focused element | never `none|0px|none` |
| Section structure | every project page exposes its seven sub-nav sections, all present in the DOM | 7 of 7 on `/projects/[slug]` |
| Compare drawer | opens on Enter, takes focus, closes on Escape, returns focus to the trigger | passes at all three core viewports |
| Directory presentations | grid and table views both render with real rows, never an empty shell | row count greater than zero in both |
| Document reader | level-one heading matches the document title | passes on the seeded doc |
| Status ledger | components and honest uninstrumented rows render, tables scroll from the keyboard | passes |
| Reduced motion | no overflow and no axe violation under `prefers-reduced-motion: reduce` | passes |
| Computed style tokens | fonts from `--font-sans`/`--font-mono`, `tabular-nums` on metrics, radii from the allowed set, no shadows or gradients on surfaces | conforms; enforced by `pnpm design:lint` |

## Defects found and fixed during the audit

| Defect | Where | Resolution |
|---|---|---|
| Horizontal overflow on narrow viewports | tables and ledger on `/status`, project cards, bento grids | scroll regions and wrapping metrics; re-probed to 0 px at all 63 combinations |
| Compare-drawer trigger not focusable | `/projects` | always focusable, opens an explanatory empty state, labelled "Open compare drawer" |
| Bulk-select checkbox could never check | `/admin/projects` | driven by onChange, shift still range-selects |
| Duplicate form field ids across two forms | release and docs editors | idSuffix added to  the shared Field and TextArea components |

## Re-capture status

After each fix the browser tier was re-run in full; the final run is the one cited in
`evidence/verify-browser.log` (public 202 passed / 0 failed, admin 48 passed / 0 failed).
No screenshot is cited as evidence for a claim the run did not make.
