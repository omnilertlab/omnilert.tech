"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  aggregate,
  divisionFacets,
  filterProjects,
  languageFacets,
  languageShare,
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
  const share = useMemo(() => languageShare(members), [members]);
  const sorted = useMemo(() => [...members].sort((a, b) => a.name.localeCompare(b.name)), [members]);
  const showDocs = projects.some((project) => project.docsCount !== undefined);
  const showReleases = projects.some((project) => project.releasesCount !== undefined);
  const summaries: Array<[string, string]> = [
    ["Projects", String(totals.projectCount)],
    ...(showDocs ? [
      ["Documented projects", String(totals.documentedProjects)],
      ["Published docs", String(totals.totalDocs)],
    ] as Array<[string, string]> : []),
    ...(showReleases ? [
      ["Projects with releases", String(totals.releasedProjects)],
      ["Published releases", String(totals.totalReleases)],
    ] as Array<[string, string]> : []),
    ["Architecture diagrams", String(totals.architectureCount)],
  ];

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
        <h2 id={uid + "-filters"} className="text-lg font-semibold text-foreground">Filters</h2>

        <div className="mt-4">
          <label htmlFor={uid + "-query"} className="block text-sm font-medium text-muted-foreground">Search projects</label>
          <input
            id={uid + "-query"}
            name="q"
            type="search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="Name, tagline or tag"
            className="mt-2 h-12 w-full rounded border border-border bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-foreground">Languages</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {languages.length === 0 ? <p className="text-base text-muted-foreground">No language data is published.</p> : null}
            {languages.map((facet) => {
              const pressed = selection.languages.includes(facet.value);
              return (
                <label
                  key={facet.value}
                  className={
                    "inline-flex min-h-11 cursor-pointer items-center rounded border px-3 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring " +
                    (pressed ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground")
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
                  {facet.label} <span className={pressed ? "text-background/70" : "text-muted-foreground"}>({facet.count})</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-foreground">Divisions</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {divisions.map((facet) => {
              const pressed = selection.divisions.includes(facet.value);
              return (
                <label
                  key={facet.value}
                  className={
                    "inline-flex min-h-11 cursor-pointer items-center rounded border px-3 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring " +
                    (pressed ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground")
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
                  {facet.label} <span className={pressed ? "text-background/70" : "text-muted-foreground"}>({facet.count})</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-foreground">Status</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {statuses.map((facet) => {
              const pressed = selection.statuses.includes(facet.value);
              return (
                <label
                  key={facet.value}
                  className={
                    "inline-flex min-h-11 cursor-pointer items-center rounded border px-3 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring " +
                    (pressed ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground")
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
                  {facet.label} <span className={pressed ? "text-background/70" : "text-muted-foreground"}>({facet.count})</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded border border-foreground bg-foreground px-3 text-sm font-medium text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Apply filters
          </button>
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center rounded border border-border px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Reset
          </button>
          <a
            href={shareHref}
            data-testid="explorer-share-link"
            className="inline-flex min-h-11 items-center rounded border border-border px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Shareable link
          </a>
        </div>
      </form>

      <div className="min-w-0 md:col-span-8">
        <section aria-labelledby={uid + "-totals"}>
          <h2 id={uid + "-totals"} className="text-lg font-semibold text-foreground">Published record summary</h2>
          <dl data-testid="explorer-aggregates" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {summaries.map(([label, value]) => (
              <div key={label} className="rounded border border-border bg-surface p-4">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-mono text-xl text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {share.length > 0 ? (
          <section aria-labelledby={uid + "-langs"} className="mt-8">
            <h2 id={uid + "-langs"} className="text-lg font-semibold text-foreground">Language share of the selection</h2>
            <ul className="mt-3 space-y-2">
              {share.slice(0, 8).map((facet) => (
                <li key={facet.value} className="flex items-center gap-3 text-sm">
                  <span className="w-24 shrink-0 text-foreground">{facet.label}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded bg-border">
                    <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                      <rect width={Math.min(100, facet.count) + "%"} height="100%" className="fill-foreground" />
                    </svg>
                  </span>
                  <span className="w-10 shrink-0 text-right font-mono text-muted-foreground">{facet.count}%</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby={uid + "-projects"} className="mt-8">
          <h2 id={uid + "-projects"} className="text-lg font-semibold text-foreground">Matching projects</h2>
          {sorted.length === 0 ? (
            <p className="mt-3 text-base text-muted-foreground">No public project matches those filters.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {sorted.map((project) => (
                <li key={project.slug} className="rounded border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <Link href={"/projects/" + project.slug} className="text-base font-medium text-foreground hover:underline hover:underline-offset-4">
                      {project.name}
                    </Link>
                    <span className="text-sm capitalize text-muted-foreground">{project.status.replace(/_/g, " ")}</span>
                  </div>
                  <p className="mt-2 max-w-prose text-base leading-7 text-muted-foreground">{project.tagline}</p>
                  {project.stack.length > 0 ? (
                    <p className="mt-2 text-base leading-7 text-muted-foreground">{project.stack.slice(0, 6).join(" / ")}</p>
                  ) : null}
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm text-muted-foreground sm:grid-cols-3">
                    {showDocs ? <div><dt>Docs</dt><dd className="font-mono text-foreground">{project.docsCount}</dd></div> : null}
                    {showReleases ? <div><dt>Releases</dt><dd className="font-mono text-foreground">{project.releasesCount}</dd></div> : null}
                    <div><dt>Architecture</dt><dd className="font-mono text-foreground">{project.hasArchitecture ? "Published" : "None"}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
