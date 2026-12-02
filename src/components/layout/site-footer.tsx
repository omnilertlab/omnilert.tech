import Link from "next/link";
import { Container } from "@/components/ui/section";
import { SystemModeBadge } from "./system-mode-badge";

export interface FooterColumn {
  title: string;
  links: { label: string; href: string }[];
}

export interface SiteFooterProps {
  studioName: string;
  founderName: string;
  tagline: string;
  domain: string;
  columns: FooterColumn[];
  systemMode: "local" | "production";
  systemHealth: "ok" | "degraded";
}

export function SiteFooter({ studioName, founderName, tagline, domain, columns, systemMode, systemHealth }: SiteFooterProps) {
  return (
    <footer className="border-t border-border bg-surface">
      <Container className="py-14 md:py-20">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-5">
            <p className="text-sm font-medium text-muted-foreground">{studioName}</p>
            <p className="mt-6 max-w-xl text-balance text-3xl font-semibold leading-tight tracking-tight text-foreground md:text-4xl">
              {tagline}
            </p>
            <p className="mt-6 text-base leading-7 text-muted-foreground">Founded and built by {founderName}.</p>
            <div className="mt-8">
              <SystemModeBadge mode={systemMode} health={systemHealth} />
            </div>
          </div>
          <div className="grid min-w-0 gap-8 sm:grid-cols-3 lg:col-span-7">
            {columns.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <p className="text-sm font-medium text-muted-foreground">{column.title}</p>
                <ul className="mt-4 space-y-1">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} {studioName}. All rights reserved.</p>
          <p className="font-mono tabular-nums">{domain}</p>
        </div>
      </Container>
    </footer>
  );
}
