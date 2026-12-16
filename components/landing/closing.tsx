import Link from "next/link";

import { Brand } from "@/components/brand";
import { authRoutes } from "@/lib/auth-routes";

import { PrimaryCta } from "./primary-cta";

export function ClosingCta() {
  return (
    <section aria-labelledby="closing-title" className="px-3 pt-8 pb-20 sm:px-6 sm:pb-28">
      <div className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-card/40 px-6 py-16 text-center ring-1 ring-foreground/10 sm:py-24">
        <div aria-hidden className="absolute inset-0 -z-10 bg-landing-horizon" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-dot-grid opacity-40" />
        <h2
          id="closing-title"
          className="mx-auto max-w-3xl text-[2.25rem] leading-[1.05] font-bold tracking-[-0.035em] text-balance sm:text-6xl"
        >
          See your own website this clearly.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
          Add your website, paste one line, and watch your first visits arrive
          in minutes.
        </p>
        <div className="mt-9 flex justify-center">
          <PrimaryCta />
        </div>
      </div>
    </section>
  );
}

const FOOTER_LINKS = [
  {
    title: "Product",
    links: [
      { href: "#traffic", label: "Traffic" },
      { href: "#sources", label: "Sources" },
      { href: "#pages", label: "Pages" },
      { href: "#visitors", label: "Visitors" },
      { href: "#conversions", label: "Conversions" },
    ],
  },
  {
    title: "Learn more",
    links: [
      { href: "#marketing", label: "Comparing sources" },
      { href: "#teams", label: "Teams" },
      { href: "#how-it-works", label: "How it works" },
      { href: "#privacy", label: "Privacy" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: authRoutes.signIn, label: "Sign in", route: true },
      { href: authRoutes.signUp, label: "Create an account", route: true },
      { href: "/dashboard", label: "Dashboard", route: true },
    ],
  },
];

const linkClass =
  "rounded-sm text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60";

export function LandingFooter() {
  return (
    <footer className="border-t border-foreground/8">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Brand />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Website analytics anyone can read. No cookies, no stored IP
            addresses.
          </p>
        </div>
        {FOOTER_LINKS.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <h2 className="text-sm font-semibold">{group.title}</h2>
            <ul className="mt-4 flex flex-col gap-2.5">
              {group.links.map((link) => (
                <li key={link.href}>
                  {"route" in link ? (
                    <Link href={link.href} className={linkClass}>
                      {link.label}
                    </Link>
                  ) : (
                    <a href={link.href} className={linkClass}>
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-foreground/6">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
          © TrackZen
        </p>
      </div>
    </footer>
  );
}
