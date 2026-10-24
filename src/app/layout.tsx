import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import { SkipLink } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Independent Software Studio",
    template: "%s - Independent Software Studio",
  },
  description: "Engineering resilient developer infrastructure, applied AI systems, and autonomous web products.",
  metadataBase: new URL("http://localhost:3000"),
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
