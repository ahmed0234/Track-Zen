"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronsUpDown,
  Goal,
  LayoutDashboard,
  Settings2,
  Split,
} from "lucide-react";
import { cn } from "cn";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { areaPath, linePath, toPoints } from "./chart-path";
import {
  EXAMPLE_SITE,
  PLATFORMS,
  RANGES,
  TONE_FILL,
  daysAgoLabel,
  type RangeKey,
} from "./data";
import { LiveDot } from "./live-dot";

const RANGE_KEYS: RangeKey[] = ["7d", "30d", "90d"];
const NAV = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "Sources", icon: Split },
  { label: "Conversions", icon: Goal },
  { label: "Settings", icon: Settings2 },
];

// The product, in the hero: a working miniature of the Overview page with
// example data. The range tabs switch the numbers, and the chart answers
// pointer and arrow keys.
export function HeroDashboard() {
  const [range, setRange] = useState<RangeKey>("30d");
  const data = RANGES[range];

  return (
    <figure className="relative">
      {/* Light falling on the product from the headline's glow. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-10 -top-16 bottom-1/3 -z-10 rounded-[50%] bg-primary/20 blur-3xl"
      />
      <div className="rounded-[1.75rem] bg-card/60 p-1.5 shadow-landing backdrop-blur-xl">
        <div className="flex overflow-hidden rounded-[1.4rem] bg-night/85 ring-1 ring-foreground/6">
          <Sidebar />
          <div className="min-w-0 flex-1 p-3.5 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h3 className="text-lg font-semibold tracking-tight">Overview</h3>
                <span className="rounded-full bg-foreground/6 px-2 py-0.5 text-xs text-muted-foreground">
                  Example data
                </span>
              </div>
              <Tabs value={range} onValueChange={(value) => setRange(value as RangeKey)}>
                <TabsList aria-label="Date range" className="h-8 bg-foreground/6">
                  {RANGE_KEYS.map((key) => (
                    <TabsTrigger key={key} value={key} className="px-2.5 text-xs">
                      {RANGES[key].label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {data.kpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-foreground/[0.035] p-3.5 ring-1 ring-foreground/6"
                >
                  <dt className="truncate text-xs text-muted-foreground">{kpi.label}</dt>
                  <dd className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
                      {kpi.value}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 text-xs font-medium",
                        kpi.up ? "text-success" : "text-muted-foreground",
                      )}
                    >
                      {kpi.up ? (
                        <ArrowUpRight className="size-3" aria-hidden />
                      ) : (
                        <ArrowDownRight className="size-3" aria-hidden />
                      )}
                      <span className="sr-only">{kpi.up ? "up" : "down"}</span>
                      {kpi.change}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-2.5 grid gap-2.5 lg:grid-cols-[1.65fr_1fr]">
              <TrafficChart key={range} range={range} />
              <SourcesCard />
            </div>
          </div>
        </div>
      </div>
      <figcaption className="sr-only">
        An example TrackZen dashboard for {EXAMPLE_SITE}: visitors, page views,
        session duration and conversions, a daily traffic chart and the top
        traffic sources.
      </figcaption>
    </figure>
  );
}

function Sidebar() {
  return (
    <div className="hidden w-60 shrink-0 flex-col gap-1 border-r border-foreground/6 p-3 md:flex">
      <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-foreground/[0.04] p-2 ring-1 ring-foreground/6">
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/20 text-sm font-semibold text-primary"
        >
          Y
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{EXAMPLE_SITE}</span>
          <span className="block text-xs text-muted-foreground">Personal workspace</span>
        </span>
        <ChevronsUpDown className="size-3.5 text-muted-foreground" aria-hidden />
      </div>
      {NAV.map(({ label, icon: Icon, active }) => (
        <span
          key={label}
          className={cn(
            "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm",
            active
              ? "bg-primary/15 font-medium text-foreground"
              : "text-muted-foreground",
          )}
        >
          <Icon className={cn("size-4", active && "text-primary")} aria-hidden />
          {label}
        </span>
      ))}
      <div className="mt-auto rounded-xl bg-foreground/[0.04] p-3 ring-1 ring-foreground/6">
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <LiveDot />
          Live visitors
        </p>
        <p className="mt-1.5 text-2xl font-semibold tabular-nums">14</p>
        <p className="text-xs text-muted-foreground">On the site in the last 5 minutes</p>
      </div>
    </div>
  );
}

const W = 640;
const H = 220;

function TrafficChart({ range }: { range: RangeKey }) {
  const { visitors, pageViews } = RANGES[range];
  const count = visitors.length;
  const max = Math.max(...pageViews);
  const viewPoints = toPoints(pageViews, W, H, max);
  const visitorPoints = toPoints(visitors, W, H, max);
  const [active, setActive] = useState<number | null>(null);

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    setActive(Math.round(ratio * (count - 1)));
  };
  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
    if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(count - 1);
    else if (event.key in moves) {
      setActive((current) =>
        Math.min(count - 1, Math.max(0, (current ?? count - 1) + moves[event.key])),
      );
    } else return;
    event.preventDefault();
  };

  const x = active === null ? 0 : (active / (count - 1)) * 100;
  const mid = Math.floor((count - 1) / 2);

  return (
    <div className="rounded-2xl bg-foreground/[0.035] p-3.5 ring-1 ring-foreground/6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">Traffic</p>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full bg-chart-1" />
            Visitors
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full bg-chart-3" />
            Page views
          </span>
        </div>
      </div>

      <div
        tabIndex={0}
        role="group"
        aria-label="Daily visitors and page views. Use the arrow keys to read each day."
        className="relative mt-3 cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setActive(null)}
        onKeyDown={step}
        onBlur={() => setActive(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" aria-hidden>
          <defs>
            <linearGradient id="hero-views" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-3)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--chart-3)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hero-visitors" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((ratio) => (
            <line
              key={ratio}
              x1="0"
              x2={W}
              y1={H * ratio}
              y2={H * ratio}
              className="stroke-foreground/6"
              strokeDasharray="3 5"
            />
          ))}
          <path d={areaPath(viewPoints, H)} fill="url(#hero-views)" className="fade-on-load" />
          <path d={areaPath(visitorPoints, H)} fill="url(#hero-visitors)" className="fade-on-load" />
          <path
            d={linePath(viewPoints)}
            pathLength={1}
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            className="draw-on-load stroke-chart-3"
          />
          <path
            d={linePath(visitorPoints)}
            pathLength={1}
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="draw-on-load stroke-chart-1"
          />
          {active !== null && (
            <g>
              <line
                x1={visitorPoints[active][0]}
                x2={visitorPoints[active][0]}
                y1="0"
                y2={H}
                className="stroke-foreground/25"
              />
              <circle cx={viewPoints[active][0]} cy={viewPoints[active][1]} r="4.5" className="fill-chart-3 stroke-night" strokeWidth="2" />
              <circle cx={visitorPoints[active][0]} cy={visitorPoints[active][1]} r="5" className="fill-chart-1 stroke-night" strokeWidth="2" />
            </g>
          )}
        </svg>

        {active !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-max rounded-xl bg-popover/95 px-3 py-2 text-xs shadow-lg ring-1 ring-foreground/10 backdrop-blur"
            style={{
              left: `${x}%`,
              transform: `translateX(${x > 60 ? "calc(-100% - 12px)" : "12px"})`,
            }}
          >
            <p className="font-medium">{daysAgoLabel(active, count)}</p>
            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden className="size-2 rounded-full bg-chart-1" />
              <span className="font-medium text-foreground tabular-nums">
                {visitors[active].toLocaleString("en-US")}
              </span>
              visitors
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden className="size-2 rounded-full bg-chart-3" />
              <span className="font-medium text-foreground tabular-nums">
                {pageViews[active].toLocaleString("en-US")}
              </span>
              page views
            </p>
          </div>
        )}
        <p className="sr-only" aria-live="polite">
          {active === null
            ? ""
            : `${daysAgoLabel(active, count)}: ${visitors[active]} visitors, ${pageViews[active]} page views`}
        </p>
      </div>

      <div aria-hidden className="mt-2 flex justify-between text-[0.7rem] text-muted-foreground">
        <span>{daysAgoLabel(0, count)}</span>
        <span className="hidden sm:inline">{daysAgoLabel(mid, count)}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function SourcesCard() {
  const top = PLATFORMS.slice(0, 5);
  const largest = top[0].share;
  return (
    <div className="rounded-2xl bg-foreground/[0.035] p-3.5 ring-1 ring-foreground/6">
      <p className="text-sm font-medium">Traffic sources</p>
      <ul className="mt-3 flex flex-col gap-2.5">
        {top.map((source) => (
          <li key={source.name} className="text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="truncate">{source.name}</span>
              <span className="text-muted-foreground tabular-nums">{source.share}%</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-foreground/6">
              <div
                className={cn("h-full rounded-full", TONE_FILL[source.tone])}
                style={{ width: `${(source.share / largest) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-center gap-2 border-t border-foreground/6 pt-3 text-xs text-muted-foreground md:hidden">
        <LiveDot />
        14 people on the site right now
      </p>
    </div>
  );
}
