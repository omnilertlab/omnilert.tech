import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Terms of service", description: "The rules for using this website, its documentation and its programmatic interfaces." };

export default async function Page() {
  const studio = await getStudioProfile();
  const legalEntityName = studio.legalEntityName ?? studio.studioName;
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Legal</p>
      <h1 className="mt-3 text-heading font-semibold tracking-tight text-ink">Terms of service</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">The rules for using this website, its documentation and its programmatic interfaces.</p>
      <p className="mt-2 text-sm text-muted">
        Effective {studio.policyEffectiveDate} · Version {studio.policyVersion} · Contact: {" "}
        <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>
      </p>
      <div className="mt-10 max-w-prose space-y-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Use of the site</h2>
          <p className="mt-3 leading-relaxed text-muted">
            These terms govern use of {studio.studioName}, operated by {legalEntityName}. Content is provided for information. You may read, quote with attribution, and link to any public page. Automated access through the documented agent interfaces is subject to configured rate limits.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Acceptable use</h2>
          <p className="mt-3 leading-relaxed text-muted">Do not attempt to disrupt the service, bypass rate limits, scrape personal data, or use the platform to distribute malware. Security research is welcome when reported responsibly.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Intellectual property</h2>
          <p className="mt-3 leading-relaxed text-muted">Project names, copy and documentation are owned by {legalEntityName} unless a project states otherwise. Open-source projects are governed by their own licences.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Warranty and liability</h2>
          <p className="mt-3 leading-relaxed text-muted">The site is provided as is, without warranty. To the maximum extent permitted by law, {legalEntityName} is not liable for indirect or consequential damages arising from use of the site.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Changes</h2>
          <p className="mt-3 leading-relaxed text-muted">The effective date and version above identify the current terms. When these terms change, those persisted fields are updated for the revised version.</p>
        </section>
      </div>
    </Section>
  );
}
