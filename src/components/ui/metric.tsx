import { cn } from "@/lib/utils";

export interface MetricProps {
  label: string;
  value: string;
  hint?: string;
  className?: string;
}

export function Metric({ label, value, hint, className }: MetricProps) {
  return (
    <div className={cn("min-w-0 border-t border-border pt-4", className)}>
      <dt className="break-words font-mono text-micro uppercase text-muted-foreground">{label}</dt>
      <dd className="mt-2 break-words text-2xl font-semibold tabular-nums tracking-tight text-foreground">{value}</dd>
      {hint ? <dd className="mt-1 text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}

export function MetricGrid({ className, children }: { className?: string; children: React.ReactNode }) {
  return <dl className={cn("grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-4", className)}>{children}</dl>;
}
