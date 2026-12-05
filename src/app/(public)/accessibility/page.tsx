import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Accessibility statement", description: "An honest account of where this site stands against WCAG 2.2 AA." };

export default async function Page() {
  const studio = await getStudioProfile();
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Legal</p>
      <h1 className="mt-3 text-heading font-semibold tracking-tight text-ink">Accessibility statement</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">An honest account of where this site stands against WCAG 2.2 AA.</p>
      <p className="mt-2 text-sm text-muted">
        Effective {studio.policyEffectiveDate} · Version {studio.policyVersion} · Contact: {" "}
        <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>
      </p>
      <div className="mt-10 max-w-prose space-y-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Conformance target and testing scope</h2>
          <p className="mt-3 leading-relaxed text-muted">
            The public site targets WCAG 2.2 Level AA. Automated axe checks cover selected routes and selected viewports for serious and critical issues, and automated keyboard checks cover selected flows. No documented manual screen-reader testing has been completed. These automated checks do not establish full conformance.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Known limitations</h2>
          <p className="mt-3 leading-relaxed text-muted">
            The admin console is under development and may not provide parity with every public flow. Wide tables may require horizontal scrolling. Layouts at 320px remain unverified.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Feedback</h2>
          <p className="mt-3 leading-relaxed text-muted">
            If you encounter a barrier, email {" "}
            <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>. We aim to respond within five working days.
          </p>
        </section>
      </div>
    </Section>
  );
}
