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
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink">Accessibility statement</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">An honest account of where this site stands against WCAG 2.2 AA.</p>
      <p className="mt-2 text-sm text-muted">Last updated: {new Date().toISOString().slice(0, 10)} · Contact: {studio.supportEmail}</p>
      <div className="mt-10 max-w-prose space-y-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Conformance target</h2>
          <p className="mt-3 leading-7 text-muted">The public site targets WCAG 2.2 Level AA. Automated axe checks run across six viewports in the verification tier; manual keyboard and screen-reader checks are documented in the audit trail.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">What works</h2>
          <p className="mt-3 leading-7 text-muted">Semantic landmarks, a skip link, visible focus rings, reduced-motion support, colour contrast checked against the design tokens, and no keyboard traps in the public flows.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Known limitations</h2>
          <p className="mt-3 leading-7 text-muted">The admin console is still maturing; complex drag-and-drop editors expose keyboard alternatives but not full parity yet. Data tables are responsive but may require horizontal scrolling at 320px.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Feedback</h2>
          <p className="mt-3 leading-7 text-muted">If you encounter a barrier, email the studio and we will respond within five working days.</p>
        </section>
      </div>
    </Section>
  );
}
