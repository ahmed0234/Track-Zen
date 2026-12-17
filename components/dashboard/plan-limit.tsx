import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarRange,
  Crown,
  Globe,
  Plus,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { PAID_PLAN_IDS, PLANS, type Plan } from "@/lib/plans";

export type LimitBenefit = { icon: LucideIcon; title: string; text: string };

// The screen shown instead of the Add website form when the workspace's plan
// has no room for another website. It only explains: createSite enforces the
// limit on the server. One orchestrated moment: the scene rises in and then
// floats; with reduced motion it simply appears.
export function PlanLimitScreen({
  headline,
  description,
  usage,
  benefits,
  upgrade,
  note,
}: {
  headline: ReactNode;
  description: ReactNode;
  // Shown on the scene's badge, e.g. "1/1".
  usage: string;
  benefits: LimitBenefit[];
  // The way to more websites; null when there is none (Business, at its cap).
  upgrade: { label: string; href: string } | null;
  // A line under the actions, e.g. who can upgrade.
  note?: ReactNode;
}) {
  return (
    <section
      aria-labelledby="limit-heading"
      className="relative isolate my-auto overflow-hidden rounded-[2rem] bg-card/70 px-5 py-10 shadow-float ring-1 ring-foreground/8 backdrop-blur-sm sm:px-10 sm:py-14"
    >
      {/* Light from two corners: crimson top right, violet bottom left. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(34rem_22rem_at_100%_0%,var(--glow-4),transparent_65%),radial-gradient(30rem_20rem_at_0%_100%,var(--glow-1),transparent_65%),radial-gradient(40rem_16rem_at_50%_30%,var(--glow-2),transparent_70%)]"
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-dot-grid opacity-60" />

      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <LimitScene usage={usage} />

        <h1
          id="limit-heading"
          className="mt-8 text-[2rem] leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-700"
        >
          {headline}
        </h1>
        <p className="mt-4 max-w-xl text-base text-pretty text-muted-foreground sm:text-lg motion-safe:animate-in motion-safe:fade-in motion-safe:duration-1000">
          {description}
        </p>

        {benefits.length > 0 && (
          <ul className="mt-9 grid w-full gap-px overflow-hidden rounded-2xl bg-foreground/8 text-left shadow-card ring-1 ring-foreground/8 sm:grid-cols-3">
            {benefits.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3 bg-card/90 p-4 sm:p-5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-[inset_0_1px_0_oklch(1_0_0/0.18)] ring-1 ring-primary/15">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block font-heading text-[0.95rem] font-semibold">{title}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
          {upgrade && (
            <Button
              className="group/upgrade h-12 rounded-xl bg-signal px-6 text-base text-white shadow-[inset_0_1px_0_oklch(1_0_0/0.25),0_12px_32px_-12px_var(--signal-to)] transition-[filter,translate] hover:brightness-110 motion-safe:hover:-translate-y-0.5"
              nativeButton={false}
              render={<Link href={upgrade.href} />}
            >
              <Crown
                data-icon="inline-start"
                className="transition-transform motion-safe:group-hover/upgrade:-rotate-12"
              />
              {upgrade.label}
            </Button>
          )}
          <Button
            variant="outline"
            className="h-12 rounded-xl bg-background/60 px-6 text-base"
            nativeButton={false}
            render={<Link href="/dashboard" />}
          >
            <ArrowLeft data-icon="inline-start" />
            Back to Dashboard
          </Button>
        </div>

        <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          {note ?? "Your existing websites keep tracking, and all their data stays."}
        </p>
      </div>
    </section>
  );
}

// What upgrading changes, worked out from lib/plans.ts so it never promises
// more than the plans give. Every paid plan has the same reports; they differ
// in websites, people and how far back reports go.
export function PlanLimit({
  plan,
  used,
  limit,
  isOwner,
}: {
  plan: Plan;
  used: number;
  limit: number;
  isOwner: boolean;
}) {
  const higher = PAID_PLAN_IDS.map((id) => PLANS[id]).filter((p) => p.price > plan.price);
  const top = higher.at(-1);
  const sitesWord = (count: number) => (count === 1 ? "one website" : `${count} websites`);

  const benefits: LimitBenefit[] = [];
  if (top) {
    benefits.push({
      icon: Globe,
      title: "Add more websites",
      text: `Up to ${higher.map((p) => `${p.websites} on ${p.name}`).join(", ")}.`,
    });
    if (top.historyDays > plan.historyDays) {
      benefits.push({
        icon: CalendarRange,
        title: "Unlock longer history",
        text: `Reports that reach back ${top.historyDays} days instead of ${plan.historyDays}.`,
      });
    }
    if (top.members > plan.members) {
      benefits.push({
        icon: Users,
        title: "Access team features",
        text:
          plan.id === "free"
            ? `Team workspaces with up to ${top.members} people.`
            : `Up to ${top.members} people in a workspace.`,
      });
    }
  }

  const accent = (text: string) => (
    <span className="bg-signal bg-clip-text text-transparent">{text}</span>
  );
  const headline =
    limit === 0 ? (
      <>Team workspaces need a {accent("paid plan")}</>
    ) : (
      <>
        You&apos;ve reached your <br className="hidden sm:inline" />
        {accent(`${plan.name} plan limit`)}
      </>
    );
  const description =
    limit === 0
      ? "Your personal workspace includes one website for free. To track websites together with your team, choose a plan for this workspace."
      : top
        ? `Your ${plan.name} plan includes ${sitesWord(limit)}. Upgrade your plan to add more websites and unlock additional capabilities.`
        : `${plan.name} includes ${sitesWord(limit)}, the most TrackZen offers. Delete a website you no longer track to add another.`;

  return (
    <PlanLimitScreen
      headline={headline}
      description={description}
      usage={`${used}/${limit}`}
      benefits={benefits}
      upgrade={top ? { label: isOwner ? "Upgrade Your Plan" : "See plans", href: "/dashboard/billing" } : null}
      note={top && !isOwner ? "Only the workspace's owner can change its plan." : undefined}
    />
  );
}

// The illustration: a browser window with a traffic line and a globe tile
// with a plus, standing on a lit podium, with the usage badge ("1/1") on the
// window's corner. Built from the design tokens, so it follows the theme.
// Decorative: the headline and description say everything it shows.
function LimitScene({ usage }: { usage: string }) {
  return (
    <div
      aria-hidden
      className="group/scene relative h-56 w-full max-w-md sm:h-64 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-700"
    >
      {/* Orbit ring and podium. */}
      <div className="absolute top-[70%] left-1/2 h-24 w-[115%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-primary/20" />
      <div className="absolute bottom-3 left-1/2 h-16 w-72 -translate-x-1/2 rounded-[50%] bg-linear-to-b from-primary/70 to-primary/25 shadow-[0_28px_60px_-10px_var(--signal-from)] sm:w-80" />
      <div className="absolute bottom-7 left-1/2 h-12 w-72 -translate-x-1/2 rounded-[50%] bg-linear-to-b from-primary/30 via-card to-card shadow-[inset_0_2px_0_oklch(1_0_0/0.12)] ring-1 ring-primary/40 sm:w-80" />

      {/* Browser window, tilted towards the viewer. */}
      <div className="absolute bottom-14 left-1/2 w-60 -translate-x-[38%] perspective-[900px] animate-float sm:w-68">
        <div className="rotate-x-[8deg] -rotate-y-[14deg] rounded-2xl bg-card p-3 shadow-float ring-1 ring-foreground/10 transition-transform duration-500 group-hover/scene:-rotate-y-[6deg]">
          <div className="flex gap-1.5">
            <span className="size-2 rounded-full bg-foreground/15" />
            <span className="size-2 rounded-full bg-foreground/15" />
            <span className="size-2 rounded-full bg-foreground/15" />
          </div>
          <div className="mt-3 overflow-hidden rounded-xl bg-linear-to-b from-primary/15 to-primary/5 ring-1 ring-primary/15">
            <svg viewBox="0 0 200 90" className="h-24 w-full sm:h-28">
              <defs>
                <linearGradient id="limit-line" x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0%" stopColor="var(--signal-from)" />
                  <stop offset="100%" stopColor="var(--signal-to)" />
                </linearGradient>
                <linearGradient id="limit-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--signal-from)" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="var(--signal-from)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0 70 C20 62 30 48 50 54 S80 72 100 52 S135 30 150 40 S180 30 200 14 L200 90 L0 90 Z"
                fill="url(#limit-fill)"
              />
              <path
                d="M0 70 C20 62 30 48 50 54 S80 72 100 52 S135 30 150 40 S180 30 200 14"
                fill="none"
                stroke="url(#limit-line)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="200" cy="14" r="5" fill="var(--signal-to)" />
            </svg>
          </div>
        </div>

        {/* Usage badge on the window's corner. */}
        <span className="absolute -top-4 -right-3 rounded-2xl sm:-right-5 bg-card px-3.5 py-1.5 font-heading text-xl font-bold tabular-nums shadow-float ring-1 ring-signal/40 transition-transform duration-500 group-hover/scene:-translate-y-1">
          {usage}
        </span>
      </div>

      {/* Globe tile with the "add" badge, in front of the window. */}
      <div
        className="absolute bottom-12 left-1/2 -translate-x-[115%] animate-float"
        style={{ "--delay": "-2s" } as CSSProperties}
      >
        <div className="relative flex size-20 items-center justify-center rounded-2xl bg-linear-to-br from-card to-primary/25 shadow-float ring-1 ring-primary/30 transition-transform duration-500 group-hover/scene:-translate-x-1 sm:size-24">
          <GlobeMark />
          <span className="absolute -right-3 -bottom-3 flex size-9 items-center justify-center rounded-full bg-signal text-white shadow-[0_8px_20px_-6px_var(--signal-to)] ring-4 ring-card">
            <Plus className="size-5" strokeWidth={3} />
          </span>
        </div>
      </div>

      {/* Two sparks. */}
      <span className="absolute top-6 left-[18%] h-5 w-1.5 rotate-[-28deg] rounded-full bg-primary/70" />
      <span className="absolute top-14 left-[12%] h-1.5 w-5 rotate-[-28deg] rounded-full bg-primary/50" />
    </div>
  );
}

function GlobeMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-10 text-primary sm:size-12" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.5 3.9 5.5 3.9 9s-1.3 6.5-3.9 9c-2.6-2.5-3.9-5.5-3.9-9S9.4 5.5 12 3Z" />
    </svg>
  );
}
