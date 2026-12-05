import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { PageTransition } from "@/components/page-transition";
import { getStudioProfile } from "@/lib/content/studio";

const NAV = [
  { label: "Projects", href: "/projects" },
  { label: "Roadmap", href: "/roadmap" },
  { label: "Docs", href: "/docs" },
  { label: "About", href: "/about" },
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

  const nav = NAV.filter((item) => !disabledRoutes.has(item.href));

  return (
    <>
      <SiteHeader studioName={studio.studioName} tagline={studio.tagline} supportEmail={studio.supportEmail} nav={nav} />
      <main id="main" className="min-h-dvh">
        <PageTransition>{children}</PageTransition>
      </main>
      <SiteFooter studioName={studio.studioName} supportEmail={studio.supportEmail} />
    </>
  );
}
