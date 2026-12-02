import Link from "next/link";
import { ProjectLedger } from "@/components/project-ledger";
import { ReleaseRoadmap, type RoadmapPreview } from "@/components/release-roadmap";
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
        <Container className="grid gap-12 py-14 md:grid-cols-12 md:gap-10 md:py-20 xl:py-24">
          <div data-editorial-hero-item className="min-w-0 md:col-span-8">
            <p className="text-base font-medium text-muted-foreground">
              <span>{studio.founderName}</span> <span className="text-border-strong">/</span> {studio.founderRole}
            </p>
            <h1 className="mt-6 max-w-4xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.04em] text-foreground sm:text-5xl md:text-6xl xl:text-7xl">
              {studio.heroHeadline}
            </h1>
            <p className="mt-7 max-w-2xl text-lg leading-8 text-muted-foreground">{studio.heroSubheadline}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/projects" className={buttonStyles("primary")}>View projects</Link>
              <Link href="/about" className={buttonStyles("secondary")}>About {studio.founderName}</Link>
            </div>
          </div>

          <aside data-editorial-hero-item aria-labelledby="founder-note-heading" className="min-w-0 border-t border-border pt-6 md:col-span-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <h2 id="founder-note-heading" className="text-lg font-semibold text-foreground">A note on the work</h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground">{studio.founderBio}</p>
            <a
              href={studio.founderProfileUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground"
            >
              Founder profile on GitHub
            </a>
          </aside>
        </Container>
      </section>

      <section aria-labelledby="project-ledger-heading">
        <Container className="py-14 md:py-20 xl:py-24">
          <div className="grid gap-5 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <h2 id="project-ledger-heading" className="text-balance text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                Public work, with its sources.
              </h2>
            </div>
            <p className="max-w-prose text-base leading-7 text-muted-foreground md:col-span-5">
              Each entry links to the repository or published project notes. Source-backed drafts stay private until they are reviewed.
            </p>
          </div>
          <div className="mt-10">
            <ProjectLedger projects={projects} />
          </div>
        </Container>
      </section>

      <section aria-labelledby="inspect-work-heading" className="border-y border-border bg-surface">
        <Container className="py-14 md:py-20">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <h2 id="inspect-work-heading" className="text-3xl font-semibold tracking-tight text-foreground">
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
                  className="grid min-h-24 grid-cols-[1fr_auto] items-center gap-6 border-b border-border py-5 hover:bg-surface-subtle"
                >
                  <span>
                    <span className="block text-base font-medium text-foreground">{item.title}</span>
                    <span className="mt-1 block text-base leading-7 text-muted-foreground">{item.detail}</span>
                  </span>
                  <span aria-hidden="true" className="text-xl text-muted-foreground">↗</span>
                </Link>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {(releasesEnabled || roadmapEnabled) ? (
        <ReleaseRoadmap
          releases={releases}
          roadmap={roadmapPreview}
          releasesEnabled={releasesEnabled}
          roadmapEnabled={roadmapEnabled}
        />
      ) : null}
    </>
  );
}
