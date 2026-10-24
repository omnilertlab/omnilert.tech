import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { getFeatureFlags, requireSiteSettings } from "@/lib/services/settings";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Field, TextArea } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import { updateSettingsAction } from "@/app/(admin)/_actions/admin-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAuth({ capability: "settings.write" });
  await ensureDatabaseReady();
  const db = getDb().db;
  const [settings, flags] = await Promise.all([requireSiteSettings(db), getFeatureFlags(db)]);

  return (
    <div className="max-w-3xl">
      <SectionHeading level={1} eyebrow="Configuration" title="Settings" description="Studio identity and feature flags. Every change is revisioned and audited." />

      <ActionForm action={updateSettingsAction} submitLabel="Save settings" className="mt-8 space-y-5">
        <Field label="Studio name" name="studioName" required defaultValue={settings.studioName} />
        <Field label="Tagline" name="tagline" defaultValue={settings.tagline} />
        <TextArea label="Hero headline" name="heroHeadline" rows={2} defaultValue={settings.heroHeadline} />
        <TextArea label="Hero subheadline" name="heroSubheadline" rows={3} defaultValue={settings.heroSubheadline} />
        <Field label="Legal entity" name="legalEntityName" defaultValue={settings.legalEntityName} />
        <Field label="Support email" name="supportEmail" type="email" defaultValue={settings.supportEmail} />
        <Field label="Primary domain" name="primaryDomain" defaultValue={settings.primaryDomain} />
      </ActionForm>

      <section aria-labelledby="flags" className="mt-12">
        <h2 id="flags" className="text-lg font-semibold text-ink">Feature flags</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
          {Object.entries(flags).map(([flag, enabled]) => (
            <li key={flag} className="flex items-center justify-between gap-4 py-3">
              <span className="font-mono text-xs text-ink">{flag}</span>
              <Badge tone={enabled ? "success" : "neutral"}>{enabled ? "on" : "off"}</Badge>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
