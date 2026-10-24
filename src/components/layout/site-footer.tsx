import Link from "next/link";

export interface FooterColumn {
  title: string;
  links: { label: string; href: string }[];
}

export interface SiteFooterProps {
  studioName: string;
  tagline: string;
  domain: string;
  columns: FooterColumn[];
}

export function SiteFooter({ studioName, tagline, domain, columns }: SiteFooterProps) {
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto w-full max-w-6xl px-6 py-16">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-1">
            <p className="text-sm font-semibold uppercase tracking-widest text-ink">{studioName}</p>
            <p className="mt-3 max-w-xs text-sm leading-6 text-muted">{tagline}</p>
          </div>
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="text-xs font-medium uppercase tracking-widest text-muted">{column.title}</p>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-sm text-muted transition-colors hover:text-ink">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-xs text-muted md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {studioName}. All rights reserved.
          </p>
          <p className="font-mono">{domain}</p>
        </div>
      </div>
    </footer>
  );
}
