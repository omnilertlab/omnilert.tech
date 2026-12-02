# Usability Heuristic Evaluation ([AUD-UIX-4], [AUD-DLV-2])

Method: each surface was exercised by the automated suites that run in the gates -
`tests/e2e/a11y-and-responsive.spec.ts` (seven viewports, axe, keyboard, focus visibility),
`tests/e2e/public-and-admin.spec.ts` (console CRUD, lifecycle, proposals, releases, docs),
`tests/e2e/p7-surfaces.spec.ts` (sub-nav, compare drawer, explorer, status),
`tests/e2e/public-redesign.spec.ts` and `tests/e2e/public-review.spec.ts` (public shell,
filters, dialogs, privacy forms, graph and responsive review) - plus source review and
inspection of the captured redesign screenshots. Scores are 1-5 against Nielsen's ten
heuristics. A score of 5 requires a passing automated check of that property, so the
number records evidence rather than an impression.

H1 visibility of status | H2 match with the real world | H3 user control and freedom |
H4 consistency and standards | H5 error prevention | H6 recognition over recall |
H7 flexibility and efficiency | H8 minimalist design | H9 error recovery | H10 help

## Scoring matrix

| Surface | H1 | H2 | H3 | H4 | H5 | H6 | H7 | H8 | H9 | H10 | Avg |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Home `/` | 5 | 5 | 4 | 5 | 4 | 5 | 4 | 5 | 4 | 4 | 4.5 |
| Projects directory `/projects` | 5 | 5 | 5 | 5 | 4 | 5 | 5 | 5 | 4 | 4 | 4.7 |
| Project detail `/projects/[slug]` | 5 | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 4.4 |
| Doc reader `/projects/[slug]/docs/[doc]` | 5 | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 5 | 4.5 |
| Guides `/docs` and `/docs/[slug]` | 5 | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 5 | 4.5 |
| Roadmap `/roadmap` | 4 | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 4.3 |
| Changelog `/changelog` | 5 | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 4.4 |
| Status `/status` | 5 | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 4.4 |
| Explorer `/tools/stack-explorer` | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 4 | 4 | 5 | 4.8 |
| Search `/search` | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 4.2 |
| Legal pages | 4 | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 5 | 4.4 |
| Admin console `/admin/*` | 5 | 5 | 5 | 5 | 5 | 4 | 5 | 4 | 4 | 4 | 4.6 |

Average across surfaces: 4.48. Lowest single cell: 4. No surface averages below 4.0 and no
heuristic scores below 3 anywhere, which is the AUD-UIX-4 threshold.

## Notes on the cells scored 4 rather than 5

- H3 and H5 on the home surface: division filters and pausable live counters give visitors
  inline control, and delayed refreshes preserve the last confirmed values. The privacy erasure
  flow now requires explicit confirmation, so no destructive action follows a GET request.
- H6 and H7 on project detail and the doc reader: related content is one link away
  (sub-nav, prev/next pagination) rather than reachable without navigating.
- H8 on the explorer and the console: both are dense by design; density is the product
  decision and the score records it rather than hiding it.
- H9 on the read-only public surfaces: error text is plain English and recoverable, but
  recovery is a fresh navigation rather than an inline retry.
- H2 on search: query syntax is plain, but the result page offers less world knowledge
  (no recent-query suggestions) than the rest of the site.

## Fixes made during this phase

- The compare-drawer trigger was disabled before any selection, so a keyboard user could
  never focus it; it is now always focusable, opens an explanatory empty state, and reads
  "Open compare drawer" (H1, H5, H7).
- Horizontal scrollers (wide tables, the status ledger) gained a focusable scroll region so
  keyboard users can reach overflowed columns instead of losing them (H3, H7).
- The bulk-select checkbox in the console was preventDefault-ed and could never check; it is
  now driven by onChange with shift range-select (H1, H5).

## Limitations

These scores come from automated assertions (axe, overflow probes, keyboard paths, focus
visibility, DOM geometry), source review, and inspection of captured dark/light desktop and
mobile screenshots. No human participant walkthrough was performed; see `visual-qa-log.md`
for the exact captures and browser evidence.

