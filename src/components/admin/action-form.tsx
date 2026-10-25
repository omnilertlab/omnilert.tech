"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export interface ActionResult {
  readonly ok: boolean;
  readonly message: string;
  /** Optional destination after a successful write, followed by the client. */
  readonly redirectTo?: string;
}

/**
 * Progressive-enhancement form wrapper: server actions return { ok, message }
 * and this island surfaces the outcome without a full page reload.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  variant = "primary",
  confirm,
  className,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  children?: React.ReactNode;
  submitLabel: string;
  variant?: "primary" | "secondary" | "ghost";
  confirm?: string | undefined;
  className?: string | undefined;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const router = useRouter();

  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          const outcome = await action(formData);
          setResult(outcome);
          // The action names its destination instead of throwing a framework
          // redirect, which a programmatic call cannot follow.
          if (outcome.ok && outcome.redirectTo) router.push(outcome.redirectTo);
        });
      }}
    >
      {children}
      <Button type="submit" variant={variant} size="sm" disabled={pending}>
        {pending ? "Working…" : submitLabel}
      </Button>
      {result ? (
        <p
          role={result.ok ? "status" : "alert"}
          className={result.ok ? "mt-2 text-xs text-muted" : "mt-2 text-xs text-danger"}
        >
          {result.message}
        </p>
      ) : null}
    </form>
  );
}
