import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonStyles } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";

export const metadata: Metadata = {
  title: "Pilot intake — Shopify competitor delta",
  description:
    "After paying for the $149 Shopify competitor price and stock delta pilot, send your intake: your store, up to 5 competitor stores, and where the report should go.",
  robots: { index: false, follow: false },
};

const INTAKE_EMAIL = "hi@omnilert.tech";
const INTAKE_SUBJECT = "Competitor delta pilot intake";
const INTAKE_BODY = [
  "My store URL:",
  "Competitor stores to baseline (up to 5 URLs):",
  "1.",
  "2.",
  "3.",
  "4.",
  "5.",
  "Report destination (email address, or Slack workspace + channel):",
  "Anything specific to watch (collections, SKUs, price bands):",
  "Polar order email (if different from this address):",
].join("\n");
const INTAKE_MAILTO = `mailto:${INTAKE_EMAIL}?subject=${encodeURIComponent(
  INTAKE_SUBJECT,
)}&body=${encodeURIComponent(INTAKE_BODY)}`;

const STEPS = [
  "Send the intake email below — it takes about two minutes. We also email you this link after checkout, so you can reply to that instead.",
  "We confirm receipt by email within 1 business day and baseline your up-to-5 competitor stores (public storefront data only).",
  "Your human-verified whole-catalogue baseline and first delta report — only price, stock, new and removed variants that changed, with before and after values — arrive at your chosen destination (Slack or email) within 5 business days of your completed intake. This is a one-off done-for-you report, not an alerts subscription.",
  "If a named store is blocked, login-walled, bot-protected, or not on Shopify, we tell you and you can swap it or take a full refund; we never bypass access controls.",
];

export default async function PilotIntakePage() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();

  return (
    <Section className="border-b border-border pt-14 md:pt-20">
      <p className="text-sm font-medium text-muted-foreground">
        OmniLertLab — $149 competitor delta pilot
      </p>
      <h1 className="mt-5 max-w-3xl text-balance text-display-sm font-semibold text-foreground">
        Thanks — one short intake and we start
      </h1>
      <p className="mt-6 max-w-prose text-lg leading-8 text-muted-foreground">
        Your payment is handled by Polar; your receipt comes from them. To start your pilot we
        need your store, up to 5 competitor Shopify stores, and where the report should go.
      </p>
      <ol className="mt-8 max-w-prose list-decimal space-y-3 pl-6 text-base leading-7 text-muted-foreground">
        {STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap gap-3">
        <a href={INTAKE_MAILTO} className={buttonStyles("primary", "md")}>
          Email my intake
        </a>
      </div>
      <p className="mt-4 max-w-prose text-sm leading-6 text-muted-foreground">
        Prefer to write it yourself? Email {INTAKE_EMAIL} with subject “{INTAKE_SUBJECT}” and
        include: your store URL, up to 5 competitor store URLs, your report destination (email, or
        Slack workspace and channel), and anything specific to watch.
      </p>
      <p className="mt-4 max-w-prose text-sm leading-6 text-muted-foreground">
        Refund: if your first delta report is not delivered within 5 business days after your
        completed intake, you get a full refund. The 5-day clock starts at intake, so sending it
        now starts your pilot sooner.
      </p>
    </Section>
  );
}
