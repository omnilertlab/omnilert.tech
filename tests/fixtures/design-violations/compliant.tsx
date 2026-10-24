import { cn } from "@/lib/utils";

export function Compliant() {
  return (
    <section className={cn("mx-auto max-w-6xl px-6 py-24", "bg-canvas text-ink")}>
      <h1 className="text-4xl font-semibold tracking-tight">Compliant fixture</h1>
      <p className="mt-4 max-w-prose text-base text-muted">
        This fixture uses only design tokens and grid-aligned spacing.
      </p>
    </section>
  );
}
