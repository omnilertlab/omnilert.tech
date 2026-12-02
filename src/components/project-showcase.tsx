"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ProjectCard } from "@/components/project-card";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/section";
import { cn } from "@/lib/utils";

export interface ShowcaseDivision {
  id: string;
  slug: string;
  name: string;
  shortName: string;
}

export interface ShowcaseProject {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  status: string;
  divisionId: string | null;
  division: string;
  brandColorHex: string;
  stack: string[];
  languages: Array<{ name: string; percentage: number }>;
  stars: number;
  commits30d: number;
  healthScore: number;
  latestRelease: string | null;
  weeklyCommits: number[];
  logo: { src: string; alt: string };
  updatedAtLabel: string;
}

export interface ProjectShowcaseProps {
  projects: ShowcaseProject[];
  divisions: ShowcaseDivision[];
}

export function ProjectShowcase({ projects, divisions }: ProjectShowcaseProps) {
  const [activeDivision, setActiveDivision] = useState("all");
  const filtered = useMemo(
    () => activeDivision === "all"
      ? projects
      : projects.filter((project) => divisions.find((division) => division.id === project.divisionId)?.slug === activeDivision),
    [activeDivision, divisions, projects],
  );

  return (
    <section aria-labelledby="project-showcase-heading">
      <Container className="py-14 md:py-20 xl:py-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl">
            <h2 id="project-showcase-heading" className="text-balance text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
              Project showcase
            </h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              Systems built to survive contact with production. Filter the portfolio by practice, then open any project for its docs, releases and health.
            </p>
          </div>
          <Link href="/projects" className={buttonStyles("ghost", "sm")}>
            View all {projects.length} projects
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="mt-10 flex flex-col gap-4 border-y border-border py-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter projects by division"
            aria-controls="project-showcase-grid"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={activeDivision === "all"}
              onClick={() => setActiveDivision("all")}
              className={buttonStyles("ghost", "sm", cn(
                "border px-3",
                activeDivision === "all" ? "border-border bg-surface text-foreground" : "border-transparent text-muted-foreground",
              ))}
            >
              All projects
            </button>
            {divisions.map((division) => (
              <button
                key={division.id}
                type="button"
                aria-pressed={activeDivision === division.slug}
                onClick={() => setActiveDivision(division.slug)}
                className={buttonStyles("ghost", "sm", cn(
                  "border px-3",
                  activeDivision === division.slug ? "border-border bg-surface text-foreground" : "border-transparent text-muted-foreground",
                ))}
              >
                {division.shortName}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4">
            <p className="font-mono text-2xs uppercase text-muted-foreground">
              {filtered.length} of {projects.length} projects
            </p>
            <p role="status" className="sr-only">{filtered.length} project{filtered.length === 1 ? "" : "s"} shown</p>
          </div>
        </div>

        <div id="project-showcase-grid" className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 md:auto-rows-fr lg:grid-cols-3">
          {filtered.map((project, index) => (
            <ProjectCard
              key={project.id}
              slug={project.slug}
              name={project.name}
              tagline={project.tagline}
              status={project.status}
              division={project.division}
              stack={project.stack}
              languages={project.languages}
              stars={project.stars}
              commits30d={project.commits30d}
              healthScore={project.healthScore}
              latestRelease={project.latestRelease}
              weeklyCommits={project.weeklyCommits}
              logo={project.logo}
              updatedAtLabel={project.updatedAtLabel}
              span={index === 0 && filtered.length > 1 ? "2x1" : "1x1"}
              {...(project.brandColorHex ? { accentHex: project.brandColorHex } : {})}
            />
          ))}
        </div>
      </Container>
    </section>
  );
}
