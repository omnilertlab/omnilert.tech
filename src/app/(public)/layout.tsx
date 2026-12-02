import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { getStudioProfile } from "@/lib/content/studio";
import { getConfig } from "@/lib/config";

const NAV = [
  { label: "Projects", href: "/projects" },
  { label: "Roadmap", href: "/roadmap" },
  { label: "Docs", href: "/docs" },
  { label: "About", href: "/about" },
];

const FOOTER_COLUMNS = [
  {
    title: "Explore",
    links: [
      { label: "Projects", href: "/projects" },
      { label: "Roadmap", href: "/roadmap" },
      { label: "Documentation", href: "/docs" },
      { label: "About", href: "/about" },
    ],
  },
  {
    title: "Engineering",
    links: [
      { label: "Changelog", href: "/changelog" },
      { label: "System status", href: "/status" },
      { label: "Stack explorer", href: "/tools/stack-explorer" },
      { label: "Search", href: "/search" },
    ],
  },
  {
    title: "Trust",
    links: [
      { label: "Disclosures", href: "/disclosures" },
      { label: "Privacy", href: "/privacy" },
      { label: "Accessibility", href: "/accessibility" },
      { label: "Terms", href: "/terms" },
    ],
  },
];

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  if (flags.publicSiteEnabled === false) notFound();

  const docsEnabled = flags.docsEnabled !== false;
  const roadmapEnabled = flags.roadmapEnabled !== false;
  const releasesEnabled = flags.releasesEnabled !== false;
  const disabledRoutes = new Set<string>();
  if (!docsEnabled) disabledRoutes.add("/docs");
  if (!roadmapEnabled) disabledRoutes.add("/roadmap");
  if (!releasesEnabled) disabledRoutes.add("/changelog");

  const nav = NAV
    .filter((item) => !disabledRoutes.has(item.href))
    .map((item) => item.href === "/about" ? { ...item, label: "About " + studio.founderName } : item);
  const footerColumns = FOOTER_COLUMNS
    .map((column) => ({
      ...column,
      links: column.links
        .filter((link) => !disabledRoutes.has(link.href))
        .map((link) => link.href === "/about" ? { ...link, label: "About " + studio.founderName } : link),
    }))
    .filter((column) => column.links.length > 0);
  const config = getConfig();

  return (
    <>
      <SiteHeader studioName={studio.studioName} nav={nav} />
      <main id="main" className="min-h-dvh">
        {children}
      </main>
      <SiteFooter
        studioName={studio.studioName}
        founderName={studio.founderName}
        tagline={studio.tagline}
        domain={studio.primaryDomain}
        columns={footerColumns}
        systemMode={config.isProduction ? "production" : "local"}
        systemHealth={config.health}
      />
    </>
  );
}
