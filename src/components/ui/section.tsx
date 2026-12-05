import { cn } from "@/lib/utils";

export interface SectionProps {
  id?: string;
  className?: string;
  children: React.ReactNode;
}

export function Container({ className, children }: SectionProps) {
  return <div className={cn("mx-auto w-full max-w-public px-6 lg:px-32", className)}>{children}</div>;
}

export function Section({ id, className, children }: SectionProps) {
  return (
    <section id={id} className={cn("py-20 md:py-24 xl:py-28", className)}>
      <Container>{children}</Container>
    </section>
  );
}

export interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  className?: string;
  level?: 1 | 2;
}

export function SectionHeading({ eyebrow, title, description, className, level = 2 }: SectionHeadingProps) {
  const Heading = level === 1 ? "h1" : "h2";
  const size = level === 1 ? "text-display-sm" : "text-heading-sm md:text-heading";
  return (
    <div className={cn("max-w-3xl", className)}>
      {eyebrow ? <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">{eyebrow}</p> : null}
      <Heading className={cn("text-balance font-semibold tracking-tight text-foreground", eyebrow ? "mt-3" : "", size)}>
        {title}
      </Heading>
      {description ? <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">{description}</p> : null}
    </div>
  );
}
