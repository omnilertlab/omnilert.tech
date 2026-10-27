# Search Engine Optimization (SEO) Audit Report ([AUD-DLV-2], [AUD-SEO-1]..[AUD-SEO-10])

- **Sitemap**: Clean `/sitemap.xml` generated dynamically from active public routes and published projects.
- **Robots Directives**: `/robots.txt` disallows `/admin/` and specifies sitemap location. Unlisted projects carry `X-Robots-Tag: noindex, nofollow`.
- **Meta Tags**: Every public page emits unique, descriptive `<title>`, `<meta name="description">`, and canonical `<link rel="canonical">`.
- **OpenGraph**: Server-generated dynamic OpenGraph images (`opengraph-image.tsx`) for home and project detail pages.
- **Headings**: Semantic heading hierarchy (single `<h1>` per page, followed by logical `<h2>` and `<h3>` nesting).
