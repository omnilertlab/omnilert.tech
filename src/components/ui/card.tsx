import { cn } from "@/lib/utils";

export interface CardProps {
  className?: string;
  children: React.ReactNode;
}

export function Card({ className, children }: CardProps) {
  return <div className={cn("rounded-lg border border-border bg-surface p-6 shadow-panel", className)}>{children}</div>;
}

export function CardTitle({ className, children }: CardProps) {
  return <h3 className={cn("text-base font-semibold tracking-tight text-foreground", className)}>{children}</h3>;
}

export function CardBody({ className, children }: CardProps) {
  return <div className={cn("mt-2 text-sm leading-6 text-muted-foreground", className)}>{children}</div>;
}
