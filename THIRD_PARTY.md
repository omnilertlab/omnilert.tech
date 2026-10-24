# Third-party licences and attribution

Complete ledger of third-party software and assets. Generated/maintained alongside
`pnpm license:audit`; every dependency must fall inside the allowlist
(MIT, ISC, Apache-2.0, BSD, 0BSD, Unlicense, CC0-1.0, MPL-2.0, CC-BY-4.0, BlueOak-1.0.0,
Python-2.0, Artistic-2.0, Zlib, MIT-0).

## Runtime dependencies

| Package | Version | Licence | Use |
| --- | --- | --- | --- |
| next | 15.5.x | MIT | App Router framework |
| react / react-dom | 19.0.0 | MIT | UI runtime |
| drizzle-orm | 0.39.x | Apache-2.0 | SQL ORM |
| @libsql/client | 0.14.x | MIT | LibSQL/Turso driver |
| zod | 3.24.x | MIT | Validation schemas |
| tailwindcss | 3.4.x | MIT | Design-token styling |
| framer-motion | 11.x | MIT | Restricted motion primitives |
| lucide-react | 0.475.x | ISC | Icon set |
| react-markdown + rehype/remark plugins | latest | MIT | Safe Markdown rendering |
| shiki | 1.29.x | MIT | Syntax highlighting |
| fuse.js | 7.x | Apache-2.0 | Client-side search |

## Fonts and assets

| Asset | Source | Licence | Use |
| --- | --- | --- | --- |
| Geist Sans / Geist Mono | Vercel (geist package) | SIL Open Font License 1.1 | UI typography |
| Lucide icons | lucide.dev | ISC | Interface iconography |
| Placeholder project artwork | generated locally (SVG) | CC0-1.0 | Seed project media |

## Datasets
No third-party datasets are bundled. Seed content is original studio copy written for this
repository and is licensed with the repository.

## Full ledger
`pnpm license:audit` inspects every installed package and fails on any licence outside the
allowlist. The generated summary is attached to audit evidence at P10.
