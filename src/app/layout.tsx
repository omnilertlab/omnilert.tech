import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Independent Software Studio",
  description: "Engineering resilient developer infrastructure, applied AI systems, and autonomous web products.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-canvas text-ink antialiased">{children}</body>
    </html>
  );
}
