import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import { listPublicProjects } from "@/lib/content/projects";

const NAV = [
  { label: "Projects", href: "/projects" },
  { label: "Roadmap", href: "/roadmap" },
  { label: "Docs", href: "/docs" },
  { label: "Studio", href: "/about" },
];

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [studio, divisions, projects] = await Promise.all([
    getStudioProfile(),
    getPublicDivisions(),
    listPublicProjects(),
  ]);
  // [ADM-2] the public palette searches only pages and public projects, so it can
  // never surface a draft: the list comes from the same visibility query /projects uses.
  const paletteItems = [
    ...NAV.map((item) => ({ label: item.label, href: item.href, group: "Pages" })),
    ...["/changelog", "/status", "/ecosystem", "/search", "/tools/stack-explorer", "/docs/api"].map((href) => ({
      label: href.slice(1).split("/").join(" ").replace("-", " "),
      href,
      group: "Pages",
    })),
    ...projects.map((project) => ({ label: project.name, href: "/projects/" + project.slug, group: "Projects", hint: project.status })),
  ];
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
        // "Security" pointed at a /security route the brief never defined (FND-003,
        // caught by audit:links); Disclosures is the real, brief-sanctioned trust
        // surface and belongs in the footer ([AUD-CMP-3]).
        { label: "Disclosures", href: "/disclosures" },
        { label: "Privacy", href: "/privacy" },
        { label: "Accessibility", href: "/accessibility" },
        { label: "Terms", href: "/terms" },
      ],
    },
  ];
  return (
    <>
      <SiteHeader studioName={studio.studioName} nav={NAV} paletteItems={paletteItems} />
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
