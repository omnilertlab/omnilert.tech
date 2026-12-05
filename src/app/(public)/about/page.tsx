import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/components/reveal";
import { buttonStyles } from "@/components/ui/button";
import { Container, Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  return {
    title: "About " + studio.founderName,
    description: studio.founderBio,
  };
}

const PRINCIPLES = [
  {
    title: "Make the interface legible",
    detail: "Clear hierarchy, keyboard access and honest states matter as much as the visual system.",
  },
  {
    title: "Keep the data model durable",
    detail: "Published work, revisions and source metadata should remain understandable as the platform changes.",
  },
  {
    title: "Document decisions beside the code",
    detail: "Architecture notes, API references and changelogs explain how a system works and what changed.",
  },
  {
    title: "Test the failure paths",
    detail: "Validation, privacy boundaries, empty states and degraded behavior are part of the product.",
  },
];

// AD-84: verified career facts only (LinkedIn, verified live 5 Dec 2026).
// No invented titles, dates, or employers. The wording avoids "Founded YYYY"
// (an e2e guard forbids that pattern on this page).
const CAREER = [
  { role: "Founder", organization: "OmniLertLab", period: "Sep 2026–Present", location: "Greater London" },
  { role: "Web Developer", organization: "Envato", period: "May 2019–Jul 2025", location: null },
  { role: "Chief Executive Officer", organization: "AvidaCo", period: "Feb 2020–Jul 2026", location: null },
  { role: "IT Support", organization: "Snappfood", period: "Feb 2018–Jan 2019", location: null },
  { role: "Instructor", organization: "FaraDars", period: "Apr 2015–Sep 2018", location: null },
];

export default async function AboutPage() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const docsEnabled = studio.featureFlags.docsEnabled !== false;
  // AD-84: the LinkedIn profile comes from the seed's founderSameAs (the
  // single source for verified founder profiles), never hard-coded here.
  const linkedInUrl = studio.founderSameAs.find((url) => {
    try {
      return new URL(url).hostname === "www.linkedin.com";
    } catch {
      return false;
    }
  });

  return (
    <>
      <Section className="border-b border-border pt-14 md:pt-20">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="min-w-0 md:col-span-8">
            <p className="text-sm font-medium text-muted-foreground">{studio.founderRole}</p>
            <h1
              className="hero-fade mt-5 text-balance text-display-sm font-semibold text-foreground"
              data-hero-dur="500"
            >
              {studio.founderName}
            </h1>
          </div>
          <div className="min-w-0 md:col-span-4">
            <p className="text-lg leading-8 text-muted-foreground">{studio.founderBio}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={studio.founderProfileUrl}
                target="_blank"
                rel="noreferrer noopener"
                className={buttonStyles("ghost", "md")}
              >
                GitHub profile
              </a>
              {linkedInUrl ? (
                <a
                  href={linkedInUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={buttonStyles("ghost", "md")}
                >
                  LinkedIn profile
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </Section>

      <Section>
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">How I work</h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              {studio.founderName} founded {studio.studioName} as a single-founder engineering workspace for building and documenting software in the open.
            </p>
          </div>
          <div className="border-t border-border md:col-span-8">
            {PRINCIPLES.map((principle, index) => (
              <Reveal as="article" key={principle.title} index={index} className="grid gap-3 border-b border-border py-7 sm:grid-cols-2 sm:gap-8">
                <h3 className="text-lg font-semibold text-foreground">{principle.title}</h3>
                <p className="text-base leading-7 text-muted-foreground">{principle.detail}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </Section>

      <Section>
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Background</h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              What {studio.studioName} builds, and the work before it.
            </p>
          </div>
          <div className="border-t border-border md:col-span-8">
            <p className="max-w-prose text-base leading-7 text-muted-foreground">
              A full-stack developer and Cisco wireless and security specialist. The lab builds developer APIs, remote
              MCP servers, Apify Actors, and Minecraft and FiveM game-server software.
            </p>
            <ul className="mt-8 divide-y divide-border border-y border-border">
              {CAREER.map((entry) => (
                <li
                  key={entry.role + entry.organization}
                  className="grid gap-1 py-5 sm:grid-cols-2 sm:gap-8"
                >
                  <p className="text-base font-semibold text-foreground">
                    {entry.role}, {entry.organization}
                  </p>
                  <p className="text-base text-muted-foreground">
                    {entry.period}
                    {entry.location ? ` · ${entry.location}` : null}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <section className="border-y border-border">
        <Container className="py-14 md:py-20">
          <Reveal>
            <div className="grid gap-8 md:grid-cols-12 md:items-end">
              <div className="md:col-span-7">
                <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Follow the engineering record</h2>
                <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
                  Public projects and their engineering records are the useful evidence of the work. Unsupported metrics are not used as a substitute for it.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 md:col-span-5 md:justify-end">
                <Link href="/projects" className={buttonStyles("primary")}>View projects</Link>
                {docsEnabled ? <Link href="/docs" className={buttonStyles("secondary")}>Read the docs</Link> : null}
              </div>
            </div>
          </Reveal>
        </Container>
      </section>
    </>
  );
}
