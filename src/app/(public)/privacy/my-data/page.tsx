import type { Metadata } from "next";
import { Section, buttonStyles } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your data", description: "Export or erase the data this studio holds about you." };

export default async function MyDataPage() {
  const studio = await getStudioProfile();
  return (
    <Section className="pt-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Privacy</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink">Your data</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">
        This studio only stores data you submitted yourself: a waitlist email address and the date it was added.
      </p>
      <div className="mt-10 grid max-w-3xl gap-8 md:grid-cols-2">
        <div className="rounded border border-line p-6">
          <h2 className="text-base font-semibold text-ink">Export</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Request a JSON export of every record associated with your email address.
          </p>
          <a className={buttonStyles("secondary", "sm", "mt-4")} href={"/api/privacy/export?email="}>
            Request export
          </a>
        </div>
        <div className="rounded border border-line p-6">
          <h2 className="text-base font-semibold text-ink">Erase</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Permanently delete every waitlist record associated with your email address.
          </p>
          <a className={buttonStyles("secondary", "sm", "mt-4")} href={"/api/privacy/erase?email="}>
            Request erasure
          </a>
        </div>
      </div>
      <p className="mt-8 text-sm text-muted">
        Or email <a className="text-ink underline underline-offset-4" href={"mailto:" + studio.supportEmail}>{studio.supportEmail}</a>.
        Requests are processed within 30 days.
      </p>
    </Section>
  );
}
