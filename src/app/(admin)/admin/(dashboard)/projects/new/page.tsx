import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { SectionHeading } from "@/components/ui";
import { buttonStyles } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import { createProjectAction } from "@/app/(admin)/_actions/admin-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "New project" };

const STATUSES = ["concept", "in_development", "alpha", "beta", "live", "maintenance", "deprecated", "archived"] as const;
const VISIBILITIES = ["public", "unlisted", "private"] as const;

export default async function NewProjectPage() {
  await ensureDatabaseReady();
  const divisions = await getDb().db.select({ id: schema.divisions.id, name: schema.divisions.name }).from(schema.divisions);

  return (
    <div className="max-w-3xl">
      <div className="flex items-end justify-between gap-4">
        <SectionHeading level={1} eyebrow="Projects" title="New project" description="Creates the record, its first revision and an audit entry in one transaction." />
        <Link href="/admin/projects" className={buttonStyles("ghost", "sm")}>Back</Link>
      </div>

      <ActionForm action={createProjectAction} submitLabel="Create project" className="mt-8 space-y-5">
        <Field label="Slug" name="slug" required hint="Lowercase, hyphenated. Used in the public URL and locked once published." />
        <Field label="Name" name="name" required />
        <Field label="Tagline" name="tagline" required hint="One sentence, shown on cards." />
        <TextArea label="Summary" name="summary" rows={3} />
        <TextArea label="Description (markdown)" name="descriptionMarkdown" rows={10} hint="Sanitized on save; raw HTML is not rendered." />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Division" name="divisionId" options={["", ...divisions.map((division) => division.id)]} hint="Leave blank for none." />
          <Select label="Status" name="status" options={STATUSES} defaultValue="concept" />
          <Select label="Visibility" name="visibility" options={VISIBILITIES} defaultValue="private" />
          <Field label="Tags" name="tags" hint="Comma separated." />
        </div>
        <Checkbox label="Feature this project on the hub" name="featured" />
      </ActionForm>
    </div>
  );
}
