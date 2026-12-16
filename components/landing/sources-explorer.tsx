"use client";

import { useState } from "react";
import { cn } from "cn";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { CHANNELS, PLATFORMS, TONE_FILL, TONE_STROKE, type Share } from "./data";

const VIEWS = {
  platforms: { label: "Platforms", items: PLATFORMS },
  channels: { label: "Channels", items: CHANNELS },
} as const;
type View = keyof typeof VIEWS;

// Where the example site's visitors came from, by exact platform or grouped
// into channels. Pointing at a row highlights its slice.
export function SourcesExplorer() {
  const [view, setView] = useState<View>("platforms");
  const [active, setActive] = useState<string | null>(null);
  const items = VIEWS[view].items;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Visitors by source, last 30 days</h3>
        <Tabs
          value={view}
          onValueChange={(value) => {
            setView(value as View);
            setActive(null);
          }}
        >
          <TabsList aria-label="Group sources by" className="h-8 bg-foreground/6">
            {(Object.keys(VIEWS) as View[]).map((key) => (
              <TabsTrigger key={key} value={key} className="px-3 text-xs">
                {VIEWS[key].label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <div className="mt-5 grid items-center gap-6 sm:grid-cols-[13rem_1fr]">
        <Donut items={items} active={active} />
        <ul className="flex flex-col gap-0.5" onPointerLeave={() => setActive(null)}>
          {items.map((item) => (
            <li key={item.name}>
              <button
                type="button"
                onPointerEnter={() => setActive(item.name)}
                onFocus={() => setActive(item.name)}
                onBlur={() => setActive(null)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  active === item.name ? "bg-foreground/8" : "hover:bg-foreground/5",
                  active && active !== item.name && "opacity-55",
                )}
              >
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", TONE_FILL[item.tone])} />
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="text-muted-foreground tabular-nums">{item.visitors}</span>
                <span className="w-10 text-right font-medium tabular-nums">{item.share}%</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// Slices drawn as dashes on one circle (pathLength 100 = percent), so no
// trigonometry is needed.
function Donut({ items, active }: { items: readonly Share[]; active: string | null }) {
  const gap = 0.8;
  // Where each slice starts, in percent of the circle.
  const starts = items.map((_, index) =>
    items.slice(0, index).reduce((sum, item) => sum + item.share, 0),
  );
  const highlighted = items.find((item) => item.name === active);

  return (
    <div className="relative mx-auto aspect-square w-48 sm:w-full">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r="46" fill="none" strokeWidth="14" className="stroke-foreground/5" />
        {items.map((item, index) => {
          const dash = Math.max(0, item.share - gap);
          return (
            <circle
              key={item.name}
              cx="60"
              cy="60"
              r="46"
              fill="none"
              pathLength={100}
              strokeWidth={active === item.name ? 17 : 14}
              strokeDasharray={`${dash} ${100 - dash}`}
              strokeDashoffset={-starts[index]}
              className={cn(
                "transition-[stroke-width,opacity] duration-300",
                TONE_STROKE[item.tone],
                active && active !== item.name && "opacity-30",
              )}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold tracking-tight tabular-nums">
          {highlighted ? `${highlighted.share}%` : "12,480"}
        </span>
        <span className="max-w-24 truncate text-xs text-muted-foreground">
          {highlighted ? highlighted.name : "visitors"}
        </span>
      </div>
    </div>
  );
}
