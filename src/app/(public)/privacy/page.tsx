import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Privacy policy", description: "What this studio collects, why, where it is processed, and how long it is kept." };

export default async function Page() {
  const studio = await getStudioProfile();
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Legal</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink">Privacy policy</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">What this studio collects, why, where it is processed, and how long it is kept.</p>
      <p className="mt-2 text-sm text-muted">Last updated: {new Date().toISOString().slice(0, 10)} · Contact: {studio.supportEmail}</p>
      <div className="mt-10 max-w-prose space-y-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Data we collect</h2>
          <p className="mt-3 leading-7 text-muted">Waitlist email addresses submitted voluntarily, cookieless aggregate page analytics (no fingerprinting, no cross-site identifiers), and audit-log entries for administrative actions. No advertising trackers are used.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Processors</h2>
          <p className="mt-3 leading-7 text-muted">Hosting and database infrastructure may be provided by Vercel, Turso, Upstash and Cloudflare R2 depending on deployment configuration. Optional AI providers (OpenAI, Anthropic, Groq) receive only prompts the operator explicitly submits. The active providers are listed on this page after configuration.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Retention</h2>
          <p className="mt-3 leading-7 text-muted">Waitlist records are retained until you request erasure. Aggregate analytics rollups are retained for 90 days. Audit logs are retained for 12 months. Backups are rotated within 30 days.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Your rights</h2>
          <p className="mt-3 leading-7 text-muted">You can export or erase your waitlist record at any time through /privacy/my-data or by emailing the studio. Requests are honoured within 30 days.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Cookies</h2>
          <p className="mt-3 leading-7 text-muted">The public site sets no tracking cookies. A session cookie is used only for authenticated administration.</p>
        </section>
      </div>
    </Section>
  );
}
