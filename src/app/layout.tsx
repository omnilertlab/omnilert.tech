import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import { SkipLink } from "@/components/ui";
import { getConfig } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Independent Software Studio",
    template: "%s - Independent Software Studio",
  },
  description: "Engineering resilient developer infrastructure, applied AI systems, and autonomous web products.",
  metadataBase: new URL(getConfig().raw.APP_BASE_URL),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-canvas text-ink antialiased">
        <Providers>
          <SkipLink />
          {children}
        </Providers>
      </body>
    </html>
  );
}
