import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Section, buttonStyles } from "@/components/ui";
import { getPublicProject, getPublicReleases } from "@/lib/content/projects";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

interface PageProps { params: Promise<{ slug: string }>; }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.releasesEnabled === false) notFound();
  const project = await getPublicProject(slug, {
    docsEnabled: false,
    releasesEnabled: false,
  });
  if (!project) return { title: "Project not found" };
  return {
    title: "Releases - " + project.name,
    alternates: { canonical: "/projects/" + project.slug + "/changelog" },
    ...(project.contentOrigin === "demo" ? { robots: { index: false, follow: false } } : {}),
  };
}

function ReleaseGroup({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-4">
      <h3 className="text-xs font-medium uppercase tracking-widest text-muted">{title}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

export default async function ReleasesPage({ params }: PageProps) {
  const { slug } = await params;
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.releasesEnabled === false) notFound();
  const project = await getPublicProject(slug, {
    docsEnabled: false,
    releasesEnabled: false,
  });
  if (!project) notFound();
  const releases = await getPublicReleases(project.id);

  return (
    <Section className="pt-12">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <ol className="flex gap-2">
          <li><Link href={"/projects/" + project.slug} className="hover:text-ink">{project.name}</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">Releases</li>
        </ol>
      </nav>
      <h1 className="mt-6 text-heading font-semibold tracking-tight text-ink">Changelog</h1>
      <p className="mt-3 max-w-prose text-muted">Every published release, newest first, generated from the project database.</p>

      {releases.length === 0 ? (
        <p className="mt-10 text-sm text-muted">No public releases yet.</p>
      ) : (
        <ol className="mt-10 space-y-8">
          {releases.map((release) => (
            <li key={release.id} className="border-t border-line pt-6">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-mono text-lg font-semibold text-ink">{release.version}</h2>
                <span className="text-sm text-muted">{release.title}</span>
                {release.isPrerelease ? <Badge tone="accent">Pre-release</Badge> : null}
                <time className="ml-auto text-xs text-muted" dateTime={release.releasedAt.toISOString()}>
                  {release.releasedAt.toISOString().slice(0, 10)}
                </time>
              </div>
              <ReleaseGroup title="Added" items={release.added} />
              <ReleaseGroup title="Changed" items={release.changed} />
              <ReleaseGroup title="Fixed" items={release.fixed} />
              <ReleaseGroup title="Security" items={release.security} />
              <ReleaseGroup title="Breaking" items={release.breaking} />
            </li>
          ))}
        </ol>
      )}
      <div className="mt-12">
        <Link href={"/projects/" + project.slug} className={buttonStyles("secondary", "sm")}>Back to project</Link>
      </div>
    </Section>
  );
}
