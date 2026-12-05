import type { NextConfig } from "next";

const securityHeaders = [
  // No static Content-Security-Policy here: browsers intersect duplicate CSP
  // headers, and a static policy would veto the middleware's nonce-based one.
  // The document CSP lives in src/middleware.ts ([AUD-SEC-2]); X-Frame-Options
  // below keeps every non-document path frame-protected as well.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/**
 * Public HTML document routes (mirrors the middleware matcher). These get a
 * bfcache-friendly Cache-Control; everything else keeps Next's default.
 */
const PUBLIC_DOCUMENT_SOURCES = [
  "/",
  "/about",
  "/accessibility",
  "/changelog",
  "/disclosures",
  "/division/:slug",
  "/docs",
  "/docs/:slug",
  "/ecosystem",
  "/privacy",
  "/privacy/:path*",
  "/projects",
  "/projects/:slug",
  "/projects/:slug/changelog",
  "/projects/:slug/docs/:docSlug",
  "/roadmap",
  "/search",
  "/status",
  "/terms",
  "/tools/:path*",
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  // Perf: let server components import .woff2 files as URL strings (the font
  // preload in src/app/layout.tsx). Next has no JS-side loader for font
  // files — only the CSS url() path works out of the box. The global asset
  // generator filename (static/media/[name].[hash:8][ext]) already applies,
  // so the import emits the SAME file the @font-face rule references: one
  // copy on disk, and the preload href matches the font the CSS loads.
  webpack(config) {
    config.module.rules.push({ test: /\.(woff2?|ttf|otf|eot)$/, type: "asset/resource" });
    return config;
  },
  async headers() {
    return [
      // Perf: keep Next's immutable caching explicit for built assets, so the
      // public-document rule below can never clobber it.
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // Perf: admin stays no-store/private (matches headersForPath, [SEC-1]).
      { source: "/admin", headers: [{ key: "Cache-Control", value: "no-store, private" }] },
      {
        source: "/admin/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, private" }],
      },
      // Perf: public document pages must NOT send no-store — it blocks
      // back/forward-cache restoration (Lighthouse bf-cache, 2 failure
      // reasons: the document itself and the RSC payloads fetched for it).
      // `private, no-cache, max-age=0, must-revalidate` still forces a
      // revalidation on every revisit, so no stale content is ever served;
      // it only lets the browser keep the live page in bfcache. Pages stay
      // force-dynamic (the per-request nonce CSP in middleware requires it);
      // this header change is the safe bfcache lever for dynamic pages.
      ...PUBLIC_DOCUMENT_SOURCES.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-cache, max-age=0, must-revalidate" }],
      })),
      { source: "/:path*", headers: securityHeaders },
    ];
  },
};

export default nextConfig;
