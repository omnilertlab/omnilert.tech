import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { Container } from "@/components/ui/section";

export interface SiteFooterProps {
  studioName: string;
  supportEmail: string;
}

export function SiteFooter({ studioName, supportEmail }: SiteFooterProps) {
  return (
    <footer className="border-t border-border">
      <Container className="py-8 text-xs text-graphite-text">
        <Reveal className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p>
          © {new Date().getFullYear()} {studioName} ·{" "}
          <Link href={"mailto:" + supportEmail} className="transition-colors hover:text-frost">
            {supportEmail}
          </Link>
        </p>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-2">
          <Link href="/privacy" className="transition-colors hover:text-frost">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-frost">
            Terms
          </Link>
          <Link href="/disclosures" className="transition-colors hover:text-frost">
            Disclosures
          </Link>
          <Link href="/accessibility" className="transition-colors hover:text-frost">
            Accessibility
          </Link>
        </nav>
        </Reveal>
      </Container>
    </footer>
  );
}
