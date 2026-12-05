import { Fragment, type CSSProperties } from "react";
import Link from "next/link";
import { ProjectLedger } from "@/components/project-ledger";
import { ReleaseRoadmap, type RoadmapPreview } from "@/components/release-roadmap";
import { Reveal } from "@/components/reveal";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/section";
import { getPublicChangelog, getPublicRoadmapForProjects, listPublicProjects } from "@/lib/content/projects";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

const ROADMAP_ORDER = ["in_progress", "planned", "shipped", "paused", "cancelled"];

export default async function HomePage() {
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  const docsEnabled = flags.docsEnabled !== false;
  const releasesEnabled = flags.releasesEnabled !== false;
  const roadmapEnabled = flags.roadmapEnabled !== false;
  const [projects, releases] = await Promise.all([
    listPublicProjects({ docsEnabled, releasesEnabled }),
    releasesEnabled ? getPublicChangelog(3) : Promise.resolve([]),
  ]);
  const roadmapByProject = roadmapEnabled
    ? await getPublicRoadmapForProjects(projects.map((project) => project.id))
    : null;
  const roadmap = projects
    .flatMap((project) => (roadmapByProject?.get(project.id) ?? []).map((item) => ({ ...item, project })))
    .sort((a, b) => {
      const byStatus = ROADMAP_ORDER.indexOf(a.status) - ROADMAP_ORDER.indexOf(b.status);
      return byStatus !== 0 ? byStatus : b.priority - a.priority;
    });
  const activeRoadmap = roadmap.filter((item) => item.status !== "shipped" && item.status !== "cancelled");
  const roadmapPreview: RoadmapPreview[] = (activeRoadmap.length > 0 ? activeRoadmap : roadmap).slice(0, 3).map((item) => ({
    id: item.id,
    projectSlug: item.project.slug,
    projectName: item.project.name,
    title: item.title,
    description: item.description,
    status: item.status,
    quarterLabel: item.quarterLabel,
  }));
  const inspectionLinks = [
    { title: "Documentation", detail: "Architecture, APIs and implementation notes.", href: "/docs", enabled: docsEnabled },
    { title: "Changelog", detail: "Published changes, fixes and security notes.", href: "/changelog", enabled: releasesEnabled },
    { title: "Stack explorer", detail: "Compare the technologies behind public projects.", href: "/tools/stack-explorer", enabled: true },
  ].filter((item) => item.enabled);

  return (
    <>
      <section className="border-b border-border">
        <Container className="py-20 md:py-28 xl:py-32">
          <div data-editorial-hero-item className="max-w-5xl">
            <p className="hero-fade text-sm font-medium uppercase tracking-widest text-muted-foreground">Independent software lab</p>
            <h1
              className="mt-6 text-balance text-display font-bold uppercase tracking-tight text-foreground"
              aria-label={studio.heroHeadline}
            >
              {studio.heroHeadline.split(" ").map((word, index, words) => (
                <Fragment key={word + "-" + index}>
                  <span aria-hidden="true" className="hero-word" style={{ "--i": index } as CSSProperties}>
                    {word}
                  </span>
                  {index < words.length - 1 ? " " : null}
                </Fragment>
              ))}
            </h1>
            <p className="hero-fade mt-8 max-w-2xl text-lead text-muted-foreground" style={{ "--hero-delay": "350ms" } as CSSProperties}>
              {studio.heroSubheadline}
            </p>
            <div className="hero-fade mt-10 flex flex-wrap gap-3" style={{ "--hero-delay": "550ms" } as CSSProperties}>
              <Link href="/projects" className={buttonStyles("primary")}>View work</Link>
              <Link href="/about" className={buttonStyles("ghost")}>About the lab</Link>
            </div>
          </div>
        </Container>
      </section>

      <section aria-labelledby="project-ledger-heading">
        <Container className="py-14 md:py-20 xl:py-24">
          <Reveal>
            <div className="grid gap-5 md:grid-cols-12 md:items-end">
              <div className="md:col-span-7">
                <h2 id="project-ledger-heading" className="text-balance text-display-sm font-bold tracking-tight text-foreground">
                  Public work, with its sources.
                </h2>
              </div>
              <p className="max-w-prose text-base leading-7 text-muted-foreground md:col-span-5">
                Each entry links to the repository or published project notes. Source-backed drafts stay private until they are reviewed.
              </p>
            </div>
          </Reveal>
          <div className="mt-10">
            <ProjectLedger projects={projects} />
          </div>
        </Container>
      </section>

      <section aria-labelledby="inspect-work-heading" className="border-y border-border">
        <Container className="py-14 md:py-20">
          <Reveal>
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5">
                <h2 id="inspect-work-heading" className="text-heading-sm font-semibold tracking-tight text-foreground md:text-heading">
                  Inspect the work
                </h2>
                <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
                  Explore the engineering record and compare the technologies behind each public project.
                </p>
              </div>
              <div className="border-t border-border md:col-span-7">
                {inspectionLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex min-h-24 items-center justify-between gap-6 border-b border-border py-5"
                  >
                    <span>
                      <span className="block text-base font-medium text-foreground">{item.title}</span>
                      <span className="mt-1 block text-base leading-7 text-muted-foreground">{item.detail}</span>
                    </span>
                    <span aria-hidden="true" className="text-xl text-muted-foreground transition duration-base ease-micro group-hover:translate-x-1 group-hover:text-frost">↗</span>
                  </Link>
                ))}
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {(releasesEnabled || roadmapEnabled) ? (
        <Reveal>
          <ReleaseRoadmap
            releases={releases}
            roadmap={roadmapPreview}
            releasesEnabled={releasesEnabled}
            roadmapEnabled={roadmapEnabled}
          />
        </Reveal>
      ) : null}
    </>
  );
}
