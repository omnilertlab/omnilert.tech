import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";

const NAV = [
  { label: "Projects", href: "/projects" },
  { label: "Roadmap", href: "/roadmap" },
  { label: "Docs", href: "/docs" },
  { label: "Studio", href: "/about" },
];

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [studio, divisions] = await Promise.all([getStudioProfile(), getPublicDivisions()]);
  const footerColumns = [
    {
      title: "Studio",
      links: [
        { label: "About", href: "/about" },
        { label: "Projects", href: "/projects" },
        { label: "Roadmap", href: "/roadmap" },
        { label: "Docs", href: "/docs" },
      ],
    },
    {
      title: "Divisions",
      links: divisions.slice(0, 4).map((division) => ({ label: division.name, href: "/projects?division=" + division.slug })),
    },
    {
      title: "Trust",
      links: [
        { label: "Security", href: "/security" },
        { label: "Privacy", href: "/privacy" },
        { label: "Accessibility", href: "/accessibility" },
        { label: "Terms", href: "/terms" },
      ],
    },
  ];
  return (
    <>
      <SiteHeader studioName={studio.studioName} nav={NAV} />
      <main id="main" className="min-h-dvh">
        {children}
      </main>
      <SiteFooter
        studioName={studio.studioName}
        tagline={studio.tagline}
        domain={studio.primaryDomain}
        columns={footerColumns}
      />
    </>
  );
}
