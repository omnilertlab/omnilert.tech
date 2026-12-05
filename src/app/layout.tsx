import type { Metadata } from "next";
import { headers } from "next/headers";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
// Perf: preload the latin Space Grotesk variable font the first paint uses,
// so it no longer waits for the CSS to be fetched and parsed (Lighthouse
// critical-request chain: document -> CSS -> woff2). The import resolves to
// the hashed public URL, so the preload can never drift from the built file.
// Only the latin subset: the site is English-only and this is the file the
// browser fetches on every page. crossOrigin="anonymous" is required: fonts
// are fetched CORS, and a preload without it would be discarded and
// re-fetched. JetBrains Mono is deliberately NOT preloaded: it is not on any
// page's LCP path, and preloading it added 40 KB to pages (e.g. /about)
// that otherwise never fetch it before first paint.
import spaceGroteskLatin from "@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2";
import { Providers } from "@/components/providers";
import { SkipLink } from "@/components/ui";
import { getStudioProfile, getPublicBaseUrl } from "@/lib/content/studio";
import { buildRootMetadata, buildSiteGraph, serializeJsonLd } from "@/lib/seo";
import { CSP_NONCE_HEADER } from "@/lib/security/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  return buildRootMetadata(studio, await getPublicBaseUrl());
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [studio, requestHeaders] = await Promise.all([getStudioProfile(), headers()]);
  const nonce = requestHeaders.get(CSP_NONCE_HEADER) ?? undefined;
  const structuredData = studio.featureFlags.publicSiteEnabled === false
    ? null
    : serializeJsonLd(buildSiteGraph(studio, await getPublicBaseUrl()));

  return (
    <html lang={studio.locale} suppressHydrationWarning>
      <head>
        <link rel="preload" href={spaceGroteskLatin} as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="bg-background font-sans text-foreground antialiased">
        {structuredData === null ? null : (
          <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: structuredData }} />
        )}
        <Providers nonce={nonce}>
          <SkipLink />
          {children}
        </Providers>
      </body>
    </html>
  );
}
