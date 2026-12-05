import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Disclosures", description: "Transparency about AI usage, monetisation and data handling." };

export default async function Page() {
  const studio = await getStudioProfile();
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Legal</p>
      <h1 className="mt-3 text-heading font-semibold tracking-tight text-ink">Disclosures</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">How {studio.studioName} uses AI, handles monetisation and maintains verification evidence.</p>
      <p className="mt-2 text-sm text-muted">
        Effective {studio.policyEffectiveDate} · Version {studio.policyVersion} · Contact: {" "}
        <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>
      </p>
      <div className="mt-10 max-w-prose space-y-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">AI usage and review</h2>
          <p className="mt-3 leading-relaxed text-muted">
            AI may assist with drafting and code generation. {studio.founderName}, the founder, is responsible for review and release; AI output is not a substitute for that review. Copilot access requires an authenticated administrator and is subject to a configurable daily estimated-cost cap. Machine-originated writes can be staged as proposals; human approval is configurable and is not forced by default.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Monetisation</h2>
          <p className="mt-3 leading-relaxed text-muted">This site currently contains no advertising, affiliate or sponsored placements.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Data handling</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Data handling and deployment processors are described in the <a className="text-ink underline underline-offset-4" href="/privacy">privacy policy</a>. Daily path counts are recorded only when submitted to /api/telemetry; the public UI does not automatically submit pageviews.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-ink">Verification evidence</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Evidence logs record selected technical checks. They do not independently verify every legal, operational or human-review statement in these policies.
          </p>
        </section>
      </div>
    </Section>
  );
}
