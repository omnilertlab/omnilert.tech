import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Section, buttonStyles } from "@/components/ui";
import { CopyButton } from "@/components/ui/copy-button";
import { Markdown } from "@/components/markdown";
import { getPublicDoc, getPublicDocs, getPublicProject } from "@/lib/content/projects";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string; docSlug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.docsEnabled === false) notFound();
  const { slug, docSlug } = await params;
  const project = await getPublicProject(slug);
  if (!project) return { title: "Document not found" };
  const doc = await getPublicDoc(project.id, docSlug);
  if (!doc) return { title: "Document not found" };
  return {
    title: doc.title + " - " + project.name,
    description: doc.summary,
    alternates: { canonical: "/projects/" + project.slug + "/docs/" + doc.slug },
  };
}

export default async function ProjectDocPage({ params }: PageProps) {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.docsEnabled === false) notFound();
  const { slug, docSlug } = await params;
  const project = await getPublicProject(slug);
  if (!project) notFound();
  const [doc, docs] = await Promise.all([getPublicDoc(project.id, docSlug), getPublicDocs(project.id)]);
  if (!doc) notFound();
  const index = docs.findIndex((entry) => entry.id === doc.id);
  const previous = index > 0 ? docs[index - 1] : undefined;
  const next = index >= 0 && index < docs.length - 1 ? docs[index + 1] : undefined;

  return (
    <Section className="pt-12">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <ol className="flex flex-wrap gap-2">
          <li><Link href="/projects" className="hover:text-ink">Projects</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href={"/projects/" + project.slug} className="hover:text-ink">{project.name}</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">{doc.title}</li>
        </ol>
      </nav>

      <div className="mt-8 grid gap-12 md:grid-cols-12">
        <aside className="md:col-span-3">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">{doc.section}</p>
          <nav aria-label="Project documentation" className="mt-4">
            <ul className="space-y-2 border-l border-line">
              {docs.map((entry) => (
                <li key={entry.id}>
                  <Link
                    href={"/projects/" + project.slug + "/docs/" + entry.slug}
                    className={entry.id === doc.id ? "block border-l-2 border-ink pl-3 text-sm font-medium text-ink" : "block pl-3 text-sm text-muted hover:text-ink"}
                  >
                    {entry.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <article className="md:col-span-8 md:col-start-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-widest text-muted">{doc.tokenEstimate} tokens</p>
            <CopyButton value={"/projects/" + project.slug + "/docs/" + doc.slug + ".md"} />
          </div>
          <h1 className="mt-4 text-heading-sm font-semibold tracking-tight text-ink">{doc.title}</h1>
          <p className="mt-3 text-lg text-muted">{doc.summary}</p>
          <div className="mt-8 border-t border-line pt-8">
            <Markdown>{doc.bodyMarkdown}</Markdown>
          </div>
          <nav aria-label="Documentation pagination" className="mt-16 flex items-center justify-between gap-4 border-t border-line pt-6">
            {previous ? (
              <Link href={"/projects/" + project.slug + "/docs/" + previous.slug} className={buttonStyles("ghost", "sm")}>
                {previous.title}
              </Link>
            ) : <span />}
            {next ? (
              <Link href={"/projects/" + project.slug + "/docs/" + next.slug} className={buttonStyles("secondary", "sm")}>
                {next.title}
              </Link>
            ) : null}
          </nav>
        </article>
      </div>
    </Section>
  );
}
