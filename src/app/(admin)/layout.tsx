import type { Metadata } from "next";

/**
 * Admin route-group layout: metadata only. The document shell, providers and
 * skip link come from the root layout, so this group must not nest <html>.
 */
export const metadata: Metadata = {
  title: { default: "Control Center", template: "%s - Control Center" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
