"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

export interface ActionResult {
  readonly ok: boolean;
  readonly message: string;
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

  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          setResult(await action(formData));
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
