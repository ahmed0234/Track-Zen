import { Brand } from "@/components/brand";
import { HeaderAuthActions } from "@/components/header-auth-actions";

import { MobileNav } from "./mobile-nav";

export const SECTION_LINKS = [
  { href: "#traffic", label: "Traffic" },
  { href: "#sources", label: "Sources" },
  { href: "#conversions", label: "Conversions" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#privacy", label: "Privacy" },
] as const;

// A floating bar: brand, section links (desktop) and the account actions.
export function LandingHeader() {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4">
      <div className="relative mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-2xl bg-night/70 pr-2 pl-3 ring-1 ring-foreground/8 backdrop-blur-xl sm:pl-4">
        <Brand />
        <nav aria-label="Page sections" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {SECTION_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1.5">
          <div className="hidden items-center gap-2 sm:flex">
            <HeaderAuthActions />
          </div>
          <MobileNav links={SECTION_LINKS}>
            <HeaderAuthActions />
          </MobileNav>
        </div>
      </div>
    </header>
  );
}
