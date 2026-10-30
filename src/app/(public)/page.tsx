import Link from "next/link";
import { headers } from "next/headers";
import { Badge, buttonStyles, Metric, MetricGrid, Section, SectionHeading } from "@/components/ui";
import { ProjectCard } from "@/components/project-card";
import { listPublicProjects, type PublicProject } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import { computePortfolioAggregates } from "@/lib/math";
import { CSP_NONCE_HEADER } from "@/lib/security/headers";

export const dynamic = "force-dynamic";

function bentoSpan(index: number): "1x1" | "2x1" | "1x2" | "2x2" {
  if (index === 0) return "2x2";
  if (index % 4 === 1) return "2x1";
  if (index % 4 === 2) return "1x2";
  return "1x1";
}

export default async function HomePage() {
  const [studio, divisions, projects] = await Promise.all([getStudioProfile(), getPublicDivisions(), listPublicProjects()]);
  const organizationLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: studio.studioName,
    url: "https://" + studio.primaryDomain,
    description: studio.heroSubheadline,
    email: studio.supportEmail,
  };
  const featured = projects.filter((project) => project.featured);
  const showcase = (featured.length >= 4 ? featured : projects).slice(0, 5);
  const aggregates = computePortfolioAggregates(
    projects.map((project) => ({
      status: project.status,
      stars: project.stars,
      forks: project.forks,
      commits30d: project.commits30d,
      weeklyCommits12w: project.weeklyCommits,
      languages: Object.fromEntries(project.languages.map((language) => [language.name, language.bytes])),
      healthScore: project.healthScore,
    })),
  );

  return (
    <>
      {/* Nonced for the strict document CSP ([AUD-SEC-2]): an inline script
          without the middleware's nonce would be blocked, taking the JSON-LD
          with it. */}
      <script
        type="application/ld+json"
        nonce={(await headers()).get(CSP_NONCE_HEADER) ?? undefined}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd) }}
      />
      <section className="border-b border-line">
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-24 md:grid-cols-12">
          <div className="md:col-span-8">
            <Badge tone="accent" dot>
              {studio.studioShortName} · Independent software studio
            </Badge>
            <h1 className="mt-6 text-5xl font-semibold leading-tight tracking-tight text-ink md:text-6xl">
              {studio.heroHeadline}
            </h1>
            <p className="mt-6 max-w-prose text-lg leading-8 text-muted">{studio.heroSubheadline}</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link href="/projects" className={buttonStyles("primary")}>
                Explore the portfolio
              </Link>
              <Link href="/about" className={buttonStyles("secondary")}>
                Read the studio brief
              </Link>
            </div>
          </div>
          <aside className="min-w-0 md:col-span-4 md:border-l md:border-line md:pl-8">
            <p className="text-xs font-medium uppercase tracking-widest text-muted">Studio telemetry</p>
            <MetricGrid className="mt-4 grid-cols-1 sm:grid-cols-2">
              <Metric label="Public projects" value={String(aggregates.totalPublicProjects)} />
              <Metric label="Live in production" value={String(aggregates.liveProductionCount)} />
              <Metric label="Stars" value={aggregates.totalStars.toLocaleString("en-US")} />
              <Metric label="Commits / 30d" value={String(aggregates.totalCommits30d)} />
            </MetricGrid>
            <p className="mt-6 text-xs leading-6 text-muted">
              Mean health {aggregates.meanHealthScore.toFixed(1)} · Median {aggregates.medianHealthScore.toFixed(1)}
            </p>
          </aside>
        </div>
      </section>

      <Section id="portfolio">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading
            eyebrow="Selected work"
            title="Systems built to survive contact with production."
            description="Each project ships with documentation, a public changelog, a roadmap and live health telemetry."
          />
          <Link href="/projects" className={buttonStyles("ghost", "sm")}>
            View all {projects.length} projects
          </Link>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 md:auto-rows-fr lg:grid-cols-4">
          {showcase.map((project: PublicProject, index: number) => (
            <ProjectCard
              key={project.id}
              slug={project.slug}
              name={project.name}
              tagline={project.tagline}
              status={project.status}
              division={divisions.find((division) => division.id === project.divisionId)?.shortName ?? "Studio"}
              stack={project.stack}
              languages={project.languages}
              stars={project.stars}
              commits30d={project.commits30d}
              healthScore={project.healthScore}
              latestRelease={project.latestRelease?.version ?? null}
              weeklyCommits={project.weeklyCommits}
              updatedAt={project.updatedAt}
              span={bentoSpan(index)}
            />
          ))}
        </div>
      </Section>

      <Section className="border-y border-line bg-surface">
        <SectionHeading eyebrow="Divisions" title="One studio, four applied engineering practices." />
        <div className="mt-10 grid gap-6 md:grid-cols-4">
          {divisions.map((division) => (
            <div key={division.id} className="border-t border-line pt-4">
              <p className="text-sm font-semibold text-ink">{division.name}</p>
              <p className="mt-2 text-sm leading-6 text-muted">{division.tagline}</p>
              <Link href={"/projects?division=" + division.slug} className="mt-4 inline-block text-xs font-medium uppercase tracking-widest text-ink underline underline-offset-4">
                Projects
              </Link>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <div className="grid gap-12 md:grid-cols-12">
          <div className="min-w-0 md:col-span-5">
            <SectionHeading eyebrow="The studio" title={studio.tagline} />
          </div>
          <div className="md:col-span-7">
            <p className="text-lg leading-8 text-muted">
              {studio.studioName} is an independent studio. The platform you are reading is itself one of the
              products: a white-label project control center with a public studio hub, documentation, and an
              agent-native API surface.
            </p>
            <p className="mt-4 text-lg leading-8 text-muted">
              Every surface is generated from the same database: projects, releases, roadmaps, documentation and
              telemetry. Nothing is hard-coded, so the studio can be re-branded without a code change.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/about" className={buttonStyles("secondary", "sm")}>
                About the studio
              </Link>
              <Link href="/docs" className={buttonStyles("ghost", "sm")}>
                Read the guides
              </Link>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
