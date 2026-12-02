import { ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import { cn } from "@/lib/utils";

export function healthGradeFor(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 65) return "C";
  if (score >= 50) return "D";
  return "F";
}

export function HealthBadge({ score, className }: { score: number; className?: string }) {
  const grade = healthGradeFor(score);
  const Icon = grade === "A" || grade === "B" ? ShieldCheck : grade === "C" ? ShieldAlert : ShieldX;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-2xs font-semibold tabular-nums",
        grade === "A" || grade === "B"
          ? "border-border bg-surface text-foreground"
          : grade === "C"
            ? "border-status-warn/40 bg-status-warn/10 text-status-warn"
            : "border-status-danger/40 bg-status-danger/10 text-status-danger",
        className,
      )}
      title={"Health score " + score + " / 100"}
    >
      <Icon aria-hidden="true" className="size-3" strokeWidth={1.75} />
      <span aria-hidden="true">{grade}</span>
      <span aria-hidden="true" className="font-normal text-current">{score}</span>
      <span className="sr-only">Health grade {grade}, score {score} out of 100</span>
    </span>
  );
}
