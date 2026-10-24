import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Terms of service", description: "The rules for using this website, its documentation and its programmatic interfaces." };

export default async function Page() {
  const studio = await getStudioProfile();
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Legal</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink">Terms of service</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">The rules for using this website, its documentation and its programmatic interfaces.</p>
      <p className="mt-2 text-sm text-muted">Last updated: {new Date().toISOString().slice(0, 10)} · Contact: {studio.supportEmail}</p>
      <div className="mt-10 max-w-prose space-y-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Use of the site</h2>
          <p className="mt-3 leading-7 text-muted">Content is provided for information. You may read, quote with attribution, and link to any public page. Automated access is welcome through the documented agent interfaces at reasonable rates.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Acceptable use</h2>
          <p className="mt-3 leading-7 text-muted">Do not attempt to disrupt the service, bypass rate limits, scrape personal data, or use the platform to distribute malware. Security research is welcome when reported responsibly.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Intellectual property</h2>
          <p className="mt-3 leading-7 text-muted">Project names, copy and documentation are owned by the studio unless a project states otherwise. Open-source projects are governed by their own licences.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Warranty and liability</h2>
          <p className="mt-3 leading-7 text-muted">The site is provided as is, without warranty. To the maximum extent permitted by law, the studio is not liable for indirect or consequential damages arising from use of the site.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Changes</h2>
          <p className="mt-3 leading-7 text-muted">These terms may be updated; the date above reflects the current version.</p>
        </section>
      </div>
    </Section>
  );
}
