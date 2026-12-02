"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

export function PrivacyDataForm({ action }: { action: "export" | "erase" }) {
  const uid = useId();
  const [state, setState] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const label = action === "export" ? "Request export" : "Request erasure";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();
    setState("submitting");
    try {
      const response = await fetch("/api/waitlist/data", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, action }),
      });
      if (!response.ok) throw new Error("Data request failed");
      setState("success");
    } catch {
      setState("error");
    }
  }

  return (
    <form className="mt-4 space-y-3" aria-label={"Request data " + action} onSubmit={submit} aria-busy={state === "submitting"}>
      <label htmlFor={uid + "-email"} className="block text-sm font-medium text-foreground">
        Email address
      </label>
      <input
        id={uid + "-email"}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        maxLength={254}
        required
        aria-describedby={uid + "-status"}
        className="h-11 w-full rounded-md border border-border bg-background px-3 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      <Button type="submit" variant="secondary" disabled={state === "submitting"}>
        {state === "submitting" ? "Sending…" : label}
      </Button>
      <p id={uid + "-status"} role="status" className="text-sm leading-6 text-muted-foreground">
        {state === "success" ? "If that address is on the waitlist, a confirmation link has been emailed. It expires in 30 minutes." : ""}
      </p>
      {state === "error" ? (
        <p role="alert" className="text-sm leading-6 text-status-danger">
          The request could not be sent. Try again or email the studio using the address below.
        </p>
      ) : null}
    </form>
  );
}

export function PrivacyErasureConfirmation({ token }: { token: string }) {
  const uid = useId();
  const [state, setState] = useState<"idle" | "submitting" | "success" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("submitting");
    try {
      const response = await fetch("/api/waitlist/data?token=" + encodeURIComponent(token), {
        method: "DELETE",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Data erasure failed");
      setState("success");
      window.history.replaceState({}, "", "/privacy/my-data");
    } catch {
      setState("error");
    }
  }

  return (
    <section aria-labelledby={uid + "-heading"} className="rounded-md border border-border bg-surface p-6">
      <h2 id={uid + "-heading"} className="text-xl font-semibold text-foreground">Confirm data erasure</h2>
      <p className="mt-3 text-base leading-7 text-muted-foreground">
        This permanently deletes every waitlist record associated with your email address. This action cannot be undone.
      </p>
      <form aria-label="Confirm data erasure" aria-busy={state === "submitting"} className="mt-5 space-y-3" onSubmit={submit}>
        <Button type="submit" variant="danger" disabled={state === "submitting" || state === "success"}>
          {state === "submitting" ? "Deleting…" : "Permanently delete my data"}
        </Button>
        <p id={uid + "-status"} role="status" className="text-sm leading-6 text-muted-foreground">
          {state === "success" ? "Your waitlist data has been deleted." : ""}
        </p>
        {state === "error" ? (
          <p role="alert" className="text-sm leading-6 text-status-danger">
            This link is invalid or expired, or the request could not be completed. Request a new erasure link and try again.
          </p>
        ) : null}
      </form>
    </section>
  );
}
