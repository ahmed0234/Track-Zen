import { Code2, MousePointerClick, ShieldCheck, Workflow } from "lucide-react";

import { Button } from "@/components/ui/button";

import { HeroDashboard } from "./hero-dashboard";
import { PrimaryCta, secondaryCtaClass } from "./primary-cta";

// Staggered entrance for the hero's first paint: the page's one orchestrated
// moment. Off with reduced motion.
const enter =
  "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-3 motion-safe:duration-700 motion-safe:fill-mode-both";

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-landing-hero" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[44rem] bg-dot-grid opacity-40"
      />

      <div className="mx-auto flex max-w-6xl flex-col items-center px-4 pt-14 text-center sm:px-6 sm:pt-20 lg:pt-24">
        <p
          className={`${enter} inline-flex items-center gap-2 rounded-full bg-foreground/[0.05] px-3.5 py-1.5 text-sm text-muted-foreground ring-1 ring-foreground/10`}
        >
          <ShieldCheck className="size-4 text-success" aria-hidden />
          Website analytics without cookies
        </p>
        <h1
          id="hero-title"
          className={`${enter} mt-7 max-w-5xl text-[2.6rem] leading-[1.02] font-bold tracking-[-0.04em] text-balance motion-safe:delay-75 sm:text-6xl lg:text-[5.25rem]`}
        >
          Your website traffic,
          <br className="hidden sm:block" /> finally explained.
        </h1>
        <p
          className={`${enter} mt-6 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground motion-safe:delay-150 sm:text-xl`}
        >
          See how many people visit, where they come from, which pages they
          read, and when they call, book or send you a form. One clear dashboard
          for every website you run.
        </p>
        <div
          className={`${enter} mt-9 flex w-full flex-col justify-center gap-3 motion-safe:delay-200 sm:w-auto sm:flex-row`}
        >
          <PrimaryCta />
          <Button
            size="lg"
            variant="outline"
            nativeButton={false}
            render={<a href="#traffic" />}
            className={secondaryCtaClass}
          >
            See what you&apos;ll learn
          </Button>
        </div>
        <p className={`${enter} mt-4 text-sm text-muted-foreground motion-safe:delay-300`}>
          One line of code. Your first visits show up within seconds.
        </p>
      </div>

      <div
        className={`${enter} mx-auto mt-14 max-w-6xl px-3 motion-safe:delay-300 motion-safe:duration-1000 sm:mt-16 sm:px-6`}
      >
        <HeroDashboard />
      </div>

      <Facts />
    </section>
  );
}

const FACTS = [
  {
    icon: ShieldCheck,
    title: "Private by design",
    text: "No cookies and no stored IP addresses",
  },
  {
    icon: Code2,
    title: "One small script",
    text: "About 8 KB, and it never blocks your page",
  },
  {
    icon: MousePointerClick,
    title: "Conversions found for you",
    text: "Calls, bookings and forms, with no tagging",
  },
  {
    icon: Workflow,
    title: "Works on any website",
    text: "WordPress, Next.js, SvelteKit or plain HTML",
  },
];

function Facts() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-14 pb-6 sm:px-6">
      <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        {FACTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="text-sm text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
