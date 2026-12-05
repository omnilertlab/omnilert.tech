import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Section } from "@/components/ui";
import { Markdown } from "@/components/markdown";
import { ScrollProgress } from "@/components/scroll-progress";
import { CopyButton } from "@/components/ui/copy-button";
import { getPublicGuide, listPublicGuides } from "@/lib/content/guides";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

interface PageProps { params: Promise<{ slug: string }>; }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.docsEnabled === false) notFound();
  const { slug } = await params;
  const guide = await getPublicGuide(slug);
  if (!guide) return { title: "Guide not found" };
  return { title: guide.title, description: guide.summary, alternates: { canonical: "/docs/" + guide.slug } };
}

export default async function GuidePage({ params }: PageProps) {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.docsEnabled === false) notFound();
  const { slug } = await params;
  const guide = await getPublicGuide(slug);
  if (!guide) notFound();
  const guides = await listPublicGuides();
  const index = guides.findIndex((entry) => entry.slug === guide.slug);
  const next = index >= 0 && index < guides.length - 1 ? guides[index + 1] : undefined;
  return (
    <>
      <ScrollProgress />
      <Section className="pt-12">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <ol className="flex gap-2">
          <li><Link href="/docs" className="hover:text-ink">Docs</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">{guide.title}</li>
        </ol>
      </nav>
      <div className="mt-8 grid gap-12 md:grid-cols-12">
        <article className="md:col-span-8">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-heading-sm font-semibold tracking-tight text-ink">{guide.title}</h1>
            <CopyButton value={"/docs/" + guide.slug} />
          </div>
          <p className="mt-3 text-lg text-muted">{guide.summary}</p>
          <div className="mt-8 border-t border-line pt-8">
            <Markdown>{guide.bodyMarkdown}</Markdown>
          </div>
        </article>
        <aside className="md:col-span-3 md:col-start-10">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">All docs</p>
          <ul className="mt-3 space-y-2">
            {guides.map((entry) => (
              <li key={entry.slug}>
                <Link href={"/docs/" + entry.slug} className={entry.slug === guide.slug ? "text-sm font-medium text-ink" : "text-sm text-muted hover:text-ink"}>
                  {entry.title}
                </Link>
              </li>
            ))}
          </ul>
          {next ? (
            <Link href={"/docs/" + next.slug} className="mt-8 block border-t border-line pt-4 text-sm text-ink hover:underline">
              Next: {next.title}
            </Link>
          ) : null}
        </aside>
      </div>
    </Section>
    </>
  );
}
