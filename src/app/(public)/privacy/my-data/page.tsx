import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { PrivacyDataForm, PrivacyErasureConfirmation } from "@/components/privacy-data-form";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your data", description: "Export or erase the data this studio holds about you." };

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function MyDataPage({ searchParams }: { searchParams: Promise<{ confirm?: string | string[]; token?: string | string[] }> }) {
  const [studio, params] = await Promise.all([getStudioProfile(), searchParams]);
  const erasureToken = firstParam(params.confirm) === "erase" ? firstParam(params.token) : "";
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Privacy</p>
      <h1 className="mt-3 text-heading font-semibold tracking-tight text-ink">Your data</h1>
      <p className="mt-2 text-base text-muted">
        Effective {studio.policyEffectiveDate} · Version {studio.policyVersion} · {" "}
        <a className="text-ink underline underline-offset-4" href="/privacy">Privacy policy</a>
      </p>
      <p className="mt-4 max-w-prose text-lg text-muted">
        Depending on how the service is used, stored data can include waitlist email addresses with consent and status timestamps, administrator account and session metadata (including hashed IP addresses and user agents), administrative audit metadata, and daily path counts submitted to /api/telemetry. The public UI does not automatically submit pageviews. The self-service tools below cover matching waitlist records only.
      </p>
      {erasureToken ? (
        <div className="mt-10 max-w-3xl">
          <PrivacyErasureConfirmation token={erasureToken} />
        </div>
      ) : null}
      <div className="mt-10 grid max-w-3xl gap-8 md:grid-cols-2">
        <div className="border-t border-line pt-6">
          <h2 className="text-base font-semibold text-ink">Export</h2>
          <p className="mt-2 text-base leading-relaxed text-muted">
            Request a JSON export of waitlist records matching your email address. The emailed download link expires after 30 minutes.
          </p>
          <PrivacyDataForm action="export" />
        </div>
        <div className="border-t border-line pt-6">
          <h2 className="text-base font-semibold text-ink">Erase</h2>
          <p className="mt-2 text-base leading-relaxed text-muted">
            Request deletion of waitlist records matching your email address. The emailed confirmation link expires after 30 minutes. Confirmed erasure does not remove existing audit metadata or backups.
          </p>
          <PrivacyDataForm action="erase" />
        </div>
      </div>
      <p className="mt-8 text-base leading-relaxed text-muted">
        Or email <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>.
        For other privacy requests, we aim to process emailed requests within 30 days.
      </p>
    </Section>
  );
}
