"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  aggregate,
  divisionFacets,
  filterProjects,
  healthBreakdown,
  languageFacets,
  languageShare,
  rankProjects,
  statusFacets,
  type ExplorerProject,
  type ExplorerSelection,
} from "@/lib/tools/stack-explorer";

const initialState: ExplorerSelection = { languages: [], divisions: [], statuses: [], query: "" };

function toggle(values: readonly string[], value: string): string[] {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}

export interface StackExplorerProps {
  projects: ExplorerProject[];
  /** Server-rendered state so the no-JS form can drive the same calculation. */
  initialSelection: ExplorerSelection;
}

export function StackExplorer({ projects, initialSelection }: StackExplorerProps) {
  const [selection, setSelection] = useState<ExplorerSelection>(initialSelection);
  const [queryDraft, setQueryDraft] = useState(initialSelection.query);
  const uid = useId();

  const languages = useMemo(() => languageFacets(projects), [projects]);
  const divisions = useMemo(() => divisionFacets(projects), [projects]);
  const statuses = useMemo(() => statusFacets(projects), [projects]);

  const members = useMemo(() => filterProjects(projects, selection), [projects, selection]);
  const totals = useMemo(() => aggregate(members), [members]);
  const ranked = useMemo(() => rankProjects(members), [members]);
  const share = useMemo(() => languageShare(members), [members]);

  // The selection is reproducible from a URL: the shareable link encodes exactly the
  // facets the panel is currently using, so a filtered view survives a copy ([PUB-12]).
  const shareHref = useMemo(() => {
    const params = new URLSearchParams();
    for (const language of selection.languages) params.append("language", language);
    for (const division of selection.divisions) params.append("division", division);
    for (const status of selection.statuses) params.append("status", status);
    if (selection.query.length > 0) params.append("q", selection.query);
    const query = params.toString();
    return "/tools/stack-explorer" + (query.length > 0 ? "?" + query : "");
  }, [selection]);

  const applyQuery = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setSelection((current) => ({ ...current, query: queryDraft }));
  };

  const reset = (): void => {
    setSelection(initialState);
    setQueryDraft("");
  };

  return (
    <div className="mt-10 grid gap-10 md:grid-cols-12">
      <form
        className="md:col-span-4"
        method="get"
        action="/tools/stack-explorer"
        onSubmit={applyQuery}
        aria-labelledby={uid + "-filters"}
      >
        <p id={uid + "-filters"} className="text-xs font-medium uppercase tracking-widest text-muted">
          Filters
        </p>

        <div className="mt-4">
          <label htmlFor={uid + "-query"} className="block text-xs font-medium text-muted">
            Search projects
          </label>
          <input
            id={uid + "-query"}
            name="q"
            type="search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="name, tagline or tag"
            className="mt-2 w-full rounded border border-line bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </div>

        <fieldset className="mt-6">
          <legend className="text-xs font-medium uppercase tracking-widest text-muted">Languages</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {languages.length === 0 ? <p className="text-xs text-muted">No language data.</p> : null}
            {languages.map((facet) => {
              const pressed = selection.languages.includes(facet.value);
              return (
                <label
                  key={facet.value}
                  className={
                    "cursor-pointer rounded border px-2 py-1 text-xs " +
                    (pressed ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink")
                  }
                >
                  <input
                    type="checkbox"
                    name="language"
                    value={facet.value}
                    checked={pressed}
                    onChange={() => setSelection((current) => ({ ...current, languages: toggle(current.languages, facet.value) }))}
                    className="sr-only"
                  />
                  {facet.label} <span className={pressed ? "text-canvas/70" : "text-muted"}>({facet.count})</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className="text-xs font-medium uppercase tracking-widest text-muted">Divisions</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {divisions.map((facet) => {
              const pressed = selection.divisions.includes(facet.value);
              return (
                <label
                  key={facet.value}
                  className={
                    "cursor-pointer rounded border px-2 py-1 text-xs " +
                    (pressed ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink")
                  }
                >
                  <input
                    type="checkbox"
                    name="division"
                    value={facet.value}
                    checked={pressed}
                    onChange={() => setSelection((current) => ({ ...current, divisions: toggle(current.divisions, facet.value) }))}
                    className="sr-only"
                  />
                  {facet.label} <span className={pressed ? "text-canvas/70" : "text-muted"}>({facet.count})</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className="text-xs font-medium uppercase tracking-widest text-muted">Status</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {statuses.map((facet) => {
              const pressed = selection.statuses.includes(facet.value);
              return (
                <label
                  key={facet.value}
                  className={
                    "cursor-pointer rounded border px-2 py-1 text-xs " +
                    (pressed ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink")
                  }
                >
                  <input
                    type="checkbox"
                    name="status"
                    value={facet.value}
                    checked={pressed}
                    onChange={() => setSelection((current) => ({ ...current, statuses: toggle(current.statuses, facet.value) }))}
                    className="sr-only"
                  />
                  {facet.label} <span className={pressed ? "text-canvas/70" : "text-muted"}>({facet.count})</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="submit"
            className="rounded border border-ink bg-ink px-3 py-1.5 text-xs font-medium text-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Apply filters
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Reset
          </button>
          <a
            href={shareHref}
            data-testid="explorer-share-link"
            className="rounded border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Shareable link
          </a>
        </div>
      </form>

      <div className="md:col-span-8">
        <section aria-labelledby={uid + "-totals"}>
          <h2 id={uid + "-totals"} className="text-xs font-medium uppercase tracking-widest text-muted">
            Live sub-aggregates
          </h2>
          <dl data-testid="explorer-aggregates" className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {[
              ["Projects", String(totals.projectCount)],
              ["Total stars", totals.totalStars.toLocaleString("en-US")],
              ["Commits / 30d", totals.totalCommits30d.toLocaleString("en-US")],
              ["Mean health", totals.meanHealth.toFixed(1)],
              ["Mean uptime", totals.meanUptime.toFixed(1) + "%"],
              ["Median stars", totals.medianStars.toLocaleString("en-US")],
              ["Docs", String(totals.totalDocs)],
              ["Releases", String(totals.totalReleases)],
              ["Mean commits", totals.meanCommits.toFixed(1)],
            ].map(([label, value]) => (
              <div key={label} className="rounded border border-line p-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 font-mono text-lg text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby={uid + "-grades"} className="mt-8">
          <h2 id={uid + "-grades"} className="text-xs font-medium uppercase tracking-widest text-muted">
            Grade distribution
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2 text-xs">
            {(["A", "B", "C", "D", "F"] as const).map((grade) => (
              <li key={grade} className="rounded border border-line px-2 py-1 text-muted">
                <span className="font-mono text-ink">{grade}</span> {totals.gradeHistogram[grade]}
              </li>
            ))}
          </ul>
        </section>

        {share.length > 0 ? (
          <section aria-labelledby={uid + "-langs"} className="mt-8">
            <h2 id={uid + "-langs"} className="text-xs font-medium uppercase tracking-widest text-muted">
              Language share of the selection
            </h2>
            <ul className="mt-3 space-y-2">
              {share.slice(0, 8).map((facet) => (
                <li key={facet.value} className="flex items-center gap-3 text-xs">
                  <span className="w-24 shrink-0 text-ink">{facet.label}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded bg-line">
                    {/* SVG geometry instead of an inline style: the document CSP
                        ([AUD-SEC-2]) forbids style attributes; the track's rounded
                        clipping keeps the visual identical. */}
                    <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                      <rect width={Math.min(100, facet.count) + "%"} height="100%" className="fill-ink" />
                    </svg>
                  </span>
                  <span className="w-10 shrink-0 text-right font-mono text-muted">{facet.count}%</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby={uid + "-ranking"} className="mt-8">
          <h2 id={uid + "-ranking"} className="text-xs font-medium uppercase tracking-widest text-muted">Ranked by health</h2>
          {ranked.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No project matches those filters.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {ranked.map(({ project, healthPercentile, starsPercentile }) => {
                const breakdown = healthBreakdown(project);
                return (
                  <li key={project.slug} className="rounded border border-line p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <Link href={"/projects/" + project.slug} className="text-sm font-medium text-ink hover:underline">
                        {project.name}
                      </Link>
                      <span className="font-mono text-sm text-ink">
                        {project.healthScore} <span className="text-muted">({project.healthGrade})</span>
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded bg-line">
                      <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <rect width={Math.min(100, project.healthScore) + "%"} height="100%" className="fill-accent" />
                      </svg>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-4">
                      <div className="flex justify-between gap-2">
                        <dt>Uptime</dt>
                        <dd className="font-mono text-ink">{breakdown.uptime}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Activity</dt>
                        <dd className="font-mono text-ink">{breakdown.activity}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Docs</dt>
                        <dd className="font-mono text-ink">{breakdown.docs}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Releases</dt>
                        <dd className="font-mono text-ink">{breakdown.releases}</dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-xs text-muted">
                      Health percentile <span className="font-mono text-ink">{healthPercentile}</span> · Stars percentile{" "}
                      <span className="font-mono text-ink">{starsPercentile}</span> · {project.stars.toLocaleString("en-US")} stars
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}