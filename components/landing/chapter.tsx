import type { LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "cn";

import { Reveal } from "./reveal";

export type ChapterPoint = { icon: LucideIcon; title: string; text: string };

// One question a website owner asks, answered in plain words on the left and
// shown with a close-up of the dashboard on the right. Every chapter uses the
// same reading line, so the page reads as one story.
export function Chapter({
  id,
  title,
  description,
  points,
  children,
  className,
}: {
  id: string;
  title: string;
  description: ReactNode;
  points?: ChapterPoint[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("scroll-mt-24 py-20 sm:py-28", className)}
    >
      <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14">
        <div className="lg:sticky lg:top-28 lg:col-span-5">
          <SectionTitle id={`${id}-title`}>{title}</SectionTitle>
          <div className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
            {description}
          </div>
          {points && (
            <ul className="mt-8 flex max-w-xl flex-col gap-5">
              {points.map(({ icon: Icon, title: pointTitle, text }) => (
                <li key={pointTitle} className="flex gap-3.5">
                  <span
                    aria-hidden
                    className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary ring-1 ring-primary/20"
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="leading-relaxed">
                    <span className="block font-semibold">{pointTitle}</span>
                    <span className="text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Reveal className="min-w-0 lg:col-span-7">{children}</Reveal>
      </div>
    </section>
  );
}

export function SectionTitle({
  id,
  children,
  className,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      id={id}
      className={cn(
        "text-[2rem] leading-[1.1] font-bold tracking-[-0.03em] text-balance sm:text-[2.75rem] sm:leading-[1.06]",
        className,
      )}
    >
      {children}
    </h2>
  );
}

// The large surface a chapter's visual sits on.
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-[1.75rem] bg-card/45 p-4 ring-1 ring-foreground/8 backdrop-blur-sm sm:p-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

// A smaller surface inside a panel.
export function Tile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-foreground/[0.035] p-4 ring-1 ring-foreground/6", className)}>
      {children}
    </div>
  );
}

// Plain-language note pinned to a visual: what the number means.
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "flex gap-2 rounded-xl bg-primary/10 px-3.5 py-2.5 text-sm leading-relaxed text-foreground/90 ring-1 ring-primary/20",
        className,
      )}
    >
      {children}
    </p>
  );
}

// Delay step for the reveal-* animations (globals.css).
export const stagger = (index: number) => ({ "--i": index }) as CSSProperties;
