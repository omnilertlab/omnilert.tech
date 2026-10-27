import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { requireAuth } from "@/lib/auth/current";
import { getProjectById } from "@/lib/services/projects";
import { listDocs } from "@/lib/services/documents";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, TextArea } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import {
  createDocAction,
  deleteDocAction,
  updateDocAction,
} from "@/app/(admin)/_actions/p8-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Documentation" };

export default async function AdminDocsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAuth({ capability: "doc.write" });
  await ensureDatabaseReady();
  const { id } = await params;
  const db = getDb().db;
  const project = await getProjectById(db, id);
  if (!project) notFound();

  const docs = await listDocs(db, project.id, { publishedOnly: false });
  const publishedCount = docs.filter((d) => d.isPublished).length;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted">
            <Link href="/admin/projects" className="hover:text-ink">Projects</Link>
            {" / "}
            <Link href={"/admin/projects/" + project.id} className="hover:text-ink">{project.name}</Link>
          </p>
          <SectionHeading
            className="mt-2"
            title="Documentation"
            description="Hierarchical documentation tree for this project ([ADM-8])."
          />
        </div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">
          {docs.length} total, {publishedCount} published
        </p>
      </div>

      <section aria-labelledby="doc-new-heading" className="rounded border border-line bg-surface p-6">
        <h2 id="doc-new-heading" className="text-sm font-semibold text-ink">New documentation page</h2>
        <ActionForm action={createDocAction} submitLabel="Create document">
          <input type="hidden" name="projectId" value={project.id} />
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <Field label="Slug" name="slug" required placeholder="getting-started" />
            <Field label="Title" name="title" required placeholder="Getting Started" />
          </div>
          <div className="mt-5">
            <Field label="Summary" name="summary" placeholder="One sentence summary of this guide" />
          </div>
          <div className="mt-5">
            <TextArea label="Body (GFM Markdown)" name="bodyMarkdown" rows={8} defaultValue="# Guide\n\nWrite documentation here." />
          </div>
          <div className="mt-4 flex flex-wrap gap-6">
            <Checkbox label="Publish immediately" name="isPublished" defaultChecked />
          </div>
        </ActionForm>
      </section>

      <section aria-labelledby="doc-list-heading">
        <h2 id="doc-list-heading" className="text-sm font-semibold text-ink">
          Pages ({docs.length})
        </h2>
        {docs.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No documentation pages yet.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {docs.map((doc) => (
              <li key={doc.id} className="rounded border border-line bg-surface p-4" data-testid="doc-row">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {doc.title} <span className="font-mono text-xs font-normal text-muted">({doc.slug})</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{doc.summary || "No summary"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-2xs text-muted">{doc.tokenEstimate} tokens</span>
                    <Badge tone={doc.isPublished ? "accent" : "neutral"}>
                      {doc.isPublished ? "published" : "draft"}
                    </Badge>
                  </div>
                </div>

                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-medium text-muted hover:text-ink">
                    Edit document
                  </summary>
                  <ActionForm action={updateDocAction} submitLabel="Save document">
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="docId" value={doc.id} />
                    <div className="mt-4">
                      <Field label="Title" name="title" required defaultValue={doc.title} idSuffix={doc.id} />
                    </div>
                    <div className="mt-4">
                      <Field label="Summary" name="summary" defaultValue={doc.summary} idSuffix={doc.id} />
                    </div>
                    <div className="mt-5">
                      <TextArea label="Body (GFM Markdown)" name="bodyMarkdown" rows={8} defaultValue={doc.bodyMarkdown} idSuffix={doc.id} />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-6">
                      <Checkbox label="Published" name="isPublished" defaultChecked={doc.isPublished} />
                    </div>
                  </ActionForm>
                  <ActionForm
                    action={deleteDocAction}
                    submitLabel="Delete"
                    variant="secondary"
                    confirm="Delete this document?"
                  >
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="docId" value={doc.id} />
                  </ActionForm>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
