import type { Metadata } from "next";
import { headers } from "next/headers";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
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
    <html lang={studio.locale} className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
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
