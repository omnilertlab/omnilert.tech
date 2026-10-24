import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonStyles } from "@/components/ui/button";
import { CommandPalette, type PaletteItem } from "@/components/admin/command-palette";

export interface NavItem {
  label: string;
  href: string;
}

export interface SiteHeaderProps {
  studioName: string;
  nav: NavItem[];
  paletteItems?: PaletteItem[];
  className?: string;
}

export function SiteHeader({ studioName, nav, paletteItems, className }: SiteHeaderProps) {
  return (
    <header className={cn("sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur", className)}>
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <Link href="/" className="text-sm font-semibold uppercase tracking-widest text-ink">
          {studioName}
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="text-sm text-muted transition-colors hover:text-ink">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/projects" className={buttonStyles("secondary", "sm", "hidden md:inline-flex")}>
            Projects
          </Link>
          <details className="group relative md:hidden">
            <summary className={buttonStyles("ghost", "sm", "cursor-pointer list-none")}>Menu</summary>
            <div className="absolute right-0 mt-2 w-48 rounded border border-line bg-surface p-2 shadow-panel">
              <ul className="flex flex-col">
                {nav.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="block rounded px-3 py-2 text-sm text-muted hover:bg-canvas hover:text-ink">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </details>
          {paletteItems && paletteItems.length > 0 ? (
            <CommandPalette label="Search" items={paletteItems} />
          ) : (
            <Link href="/search" className={buttonStyles("ghost", "sm")}>
              Search
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
