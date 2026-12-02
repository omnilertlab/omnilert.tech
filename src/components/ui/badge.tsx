import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-border bg-surface-subtle text-muted-foreground",
  accent: "border-accent bg-accent text-accent-ink",
  success: "border-status-ok/40 bg-status-ok/10 text-status-ok",
  warning: "border-status-warn/40 bg-status-warn/10 text-status-warn",
  danger: "border-status-danger/40 bg-status-danger/10 text-status-danger",
  info: "border-status-info/40 bg-status-info/10 text-status-info",
};

export interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  title?: string;
  children: React.ReactNode;
}

export function Badge({ tone = "neutral", dot = false, className, title, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2 py-1 font-mono text-2xs font-medium leading-none",
        TONES[tone],
        className,
      )}
      title={title}
    >
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
