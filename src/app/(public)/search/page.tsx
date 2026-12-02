import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Section, SectionHeading, buttonStyles } from "@/components/ui";
import { listPublicProjects } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Search", description: "Search every public project without JavaScript." };

interface PageProps { searchParams: Promise<{ q?: string }>; }

export default async function SearchPage({ searchParams }: PageProps) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const results = query ? await listPublicProjects({ query }) : [];
  return (
    <Section className="pt-16">
      <SectionHeading level={1} eyebrow="Search" title="Search public work." description="Server-rendered search. Works without JavaScript." />
      <form action="/search" method="get" className="mt-8 flex max-w-xl gap-2" role="search">
        <label htmlFor="q" className="sr-only">Search projects</label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Search projects"
          className="h-12 w-full rounded border border-border bg-surface px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <button type="submit" className={buttonStyles("primary", "md")}>Search</button>
      </form>
      {query.length === 0 ? (
        <p className="mt-8 text-base leading-7 text-muted-foreground">Enter a term to search project names, taglines and summaries.</p>
      ) : results.length === 0 ? (
        <EmptyState className="mt-8" title={"No results for " + query} description="Try a broader term such as a division, a language or a capability." />
      ) : (
        <ul className="mt-8 divide-y divide-border border-y border-border">
          {results.map((project) => (
            <li key={project.id} className="py-4">
              <Link href={"/projects/" + project.slug} className="text-base font-medium text-foreground hover:underline">{project.name}</Link>
              <p className="mt-1 text-base leading-7 text-muted-foreground">{project.tagline}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
