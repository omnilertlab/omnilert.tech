import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Privacy policy", description: "What this studio collects, why, where it is processed, and how long it is kept." };

export default async function Page() {
  const studio = await getStudioProfile();
  const legalEntityName = studio.legalEntityName ?? studio.studioName;
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Legal</p>
      <h1 className="mt-3 text-heading font-semibold tracking-tight text-ink">Privacy policy</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">How {studio.studioName} handles information, why it is processed and how long it is kept.</p>
      <p className="mt-2 text-base text-muted">
        Effective {studio.policyEffectiveDate} · Version {studio.policyVersion} · Contact: {" "}
        <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>
      </p>
      <div className="mt-10 max-w-prose space-y-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Data we collect</h2>
          <p className="mt-3 leading-relaxed text-muted">
            The service handles data submitted through its features, including waitlist email addresses, project and source details, consent and status timestamps; administrator account and authentication data; and session records with hashed IP addresses and user agents. Administrative actions can create audit entries containing actor, action, entity and change metadata. If a client submits a daily path count to /api/telemetry, the service stores that path and count in a daily rollup. The public UI does not automatically submit pageviews.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Processors</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Depending on deployment, Vercel, Turso, Upstash, Cloudflare R2, Resend and GitHub may process data. If live AI credentials are configured, one configured AI provider—Groq, OpenAI or Anthropic—may receive prompts explicitly submitted to AI features; without those credentials the local mock driver is used. The active deployment determines which processors operate; this page is not a live provider inventory.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Retention</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Waitlist records are retained until erased. An unsubscribe request alone does not delete a waitlist record. Analytics rollups and administrative audit entries have no automatic expiry. Local backups are created manually and are not automatically rotated; retention for remote backups and provider-held data depends on the deployment.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Your rights</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Use <a className="text-ink underline underline-offset-4" href="/privacy/my-data">/privacy/my-data</a> to request a JSON export of matching waitlist records or to request erasure. Emailed confirmation links expire after 30 minutes. Confirmed erasure deletes matching waitlist rows, but does not remove existing audit metadata or backups. For other privacy requests, email {" "}
            <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>; we aim to process emailed requests within 30 days.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Cookies and sessions</h2>
          <p className="mt-3 leading-relaxed text-muted">
            The public site sets no tracking or advertising cookies. Authenticated administration uses the HttpOnly foundry_session cookie and the script-readable foundry_csrf cookie for CSRF protection. Sessions last up to 12 hours and expire after one hour of inactivity.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Contact</h2>
          <p className="mt-3 leading-relaxed text-muted">
            {legalEntityName} can be contacted about this policy at {" "}
            <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>.
          </p>
        </section>
      </div>
    </Section>
  );
}
