"use client";

import { useState } from "react";
import { buttonStyles } from "@/components/ui/button";

const INPUT_CLASS =
  "mt-2 w-full rounded-lg border border-border bg-background px-4 py-3 text-base text-foreground";
const LABEL_CLASS = "block text-sm font-semibold text-foreground";

export function WorldBankTenderDeltaLeadForm({
  utmSource,
  utmMedium,
  utmCampaign,
}: {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setState("sending");
    setMessage("Sending…");
    try {
      const res = await fetch("/api/world-bank-tender-delta-lead", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...data,
          utm_source: utmSource,
          utm_medium: utmMedium,
          utm_campaign: utmCampaign,
        }),
      });
      const out = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setState("sent");
        setMessage("Thanks — we will send one email with your slice. No list resale.");
        form.reset();
      } else {
        setState("error");
        setMessage("Could not send: " + (out.error || res.status) + ". Please email hi@omnilert.tech instead.");
      }
    } catch {
      setState("error");
      setMessage("Network error — please email hi@omnilert.tech instead.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-xl space-y-5">
      <div>
        <label htmlFor="wb-delta-email" className={LABEL_CLASS}>
          Work email *
        </label>
        <input id="wb-delta-email" name="email" type="email" required maxLength={254} className={INPUT_CLASS} />
      </div>
      <div>
        <label htmlFor="wb-delta-sector" className={LABEL_CLASS}>
          Sector *
        </label>
        <input
          id="wb-delta-sector"
          name="sector"
          required
          maxLength={200}
          placeholder="e.g. water, transport, health — and your country if it matters"
          className={INPUT_CLASS}
        />
      </div>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden opacity-0">
        <label>
          Website <input name="website_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <button type="submit" disabled={state === "sending"} className={buttonStyles("primary", "md")}>
        Send my slice
      </button>
      <p role="status" className="text-sm leading-6 text-muted-foreground">
        {message || "One email with the slice, no list resale."}
      </p>
    </form>
  );
}
