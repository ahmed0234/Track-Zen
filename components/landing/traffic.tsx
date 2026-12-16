import { Bot, CalendarRange, Clock3 } from "lucide-react";

import { Sparkline } from "@/components/dashboard/sparkline";

import { Chapter, Panel, Tile, stagger } from "./chapter";
import { RANGES } from "./data";

// One person's day, to show how visitors, sessions and page views relate.
const DAY = [
  {
    time: "9:12 AM",
    source: "Google Search",
    pages: ["/", "/services", "/pricing"],
    engaged: "2m 10s",
  },
  {
    time: "7:40 PM",
    source: "Instagram",
    pages: ["/book-online"],
    engaged: "48s",
  },
];

const COUNTS = [
  { value: "1", label: "visitor", meaning: "One person, counted once a day" },
  { value: "2", label: "sessions", meaning: "A visit ends after 30 minutes away" },
  { value: "4", label: "page views", meaning: "Every page they opened" },
];

const visitors = RANGES["30d"].visitors;
const views = RANGES["30d"].pageViews;
// Sessions run about 1.36 per visitor in the example data.
const sessions = visitors.map((value) => Math.round(value * 1.36));

const KPIS = [
  { label: "Visitors", value: "12,480", meaning: "People who visited", trend: visitors },
  { label: "Sessions", value: "16,920", meaning: "Separate visits", trend: sessions },
  { label: "Page views", value: "41,300", meaning: "Pages opened", trend: views },
  { label: "Avg. session duration", value: "2m 48s", meaning: "Time with your page on screen" },
  { label: "Bounce rate", value: "38%", meaning: "Left after one page, within 10 seconds" },
  { label: "Pages per session", value: "2.4", meaning: "Pages read in a visit" },
];

export function TrafficChapter() {
  return (
    <Chapter
      id="traffic"
      title="How many people really visit?"
      description={
        <p>
          Visitors are people. Page views are the pages they open. TrackZen
          counts both, and how long each visit really lasts, so you can tell a
          busy week from a good one.
        </p>
      }
      points={[
        {
          icon: Bot,
          title: "Bots left out",
          text: "Search crawlers and other bots never count as visitors.",
        },
        {
          icon: Clock3,
          title: "Real reading time",
          text: "Time counts only while your page is on screen and someone is there, so a forgotten tab adds nothing.",
        },
        {
          icon: CalendarRange,
          title: "Any recent period",
          text: "The last 24 hours, 7, 30 or 90 days, each compared with the period before.",
        },
      ]}
    >
      <Panel>
        <h3 className="font-semibold">One person&apos;s day on your website</h3>
        <ol className="mt-4 flex flex-col gap-2.5">
          {DAY.map((visit, index) => (
            <li
              key={visit.time}
              className="reveal-fade flex flex-col gap-3 rounded-2xl bg-foreground/[0.035] p-3.5 ring-1 ring-foreground/6 sm:flex-row sm:items-center"
              style={stagger(index * 2)}
            >
              <div className="flex items-center justify-between gap-3 sm:w-36 sm:flex-col sm:items-start sm:gap-0.5">
                <span className="text-sm font-medium tabular-nums">{visit.time}</span>
                <span className="text-xs text-muted-foreground">from {visit.source}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {visit.pages.map((page, pageIndex) => (
                  <span key={page} className="flex items-center gap-1.5">
                    {pageIndex > 0 && (
                      <span aria-hidden className="h-px w-3 bg-foreground/20" />
                    )}
                    <span className="rounded-lg bg-primary/12 px-2.5 py-1 font-mono text-xs text-foreground ring-1 ring-primary/20">
                      {page}
                    </span>
                  </span>
                ))}
              </div>
              <span className="text-xs text-muted-foreground sm:text-right">
                <span className="font-medium text-foreground tabular-nums">{visit.engaged}</span>{" "}
                on screen
              </span>
            </li>
          ))}
        </ol>

        <dl className="mt-4 grid grid-cols-3 gap-2.5">
          {COUNTS.map((count, index) => (
            <div
              key={count.label}
              className="reveal-fade rounded-2xl p-3.5 text-center ring-1 ring-foreground/8"
              style={stagger(4 + index)}
            >
              <dt className="sr-only">{count.label}</dt>
              <dd>
                <span className="block text-3xl font-bold tracking-tight tabular-nums">
                  {count.value}
                </span>
                <span className="block text-sm font-medium">{count.label}</span>
                <span className="mt-1 hidden text-xs text-muted-foreground sm:block">
                  {count.meaning}
                </span>
              </dd>
            </div>
          ))}
        </dl>

        <h3 className="mt-7 font-semibold">Your last 30 days, in six numbers</h3>
        <dl className="mt-4 grid grid-cols-2 gap-2.5 xl:grid-cols-3">
          {KPIS.map((kpi) => (
            <Tile key={kpi.label} className="p-3.5">
              <div className="flex items-center justify-between gap-3">
                <dt className="truncate text-xs text-muted-foreground">{kpi.label}</dt>
                {kpi.trend && (
                  <Sparkline values={kpi.trend} className="hidden h-6 w-16 shrink-0 sm:block" />
                )}
              </div>
              <dd className="mt-1">
                <span className="block text-xl font-semibold tracking-tight tabular-nums">
                  {kpi.value}
                </span>
                <span className="block text-xs text-muted-foreground">{kpi.meaning}</span>
              </dd>
            </Tile>
          ))}
        </dl>
      </Panel>
    </Chapter>
  );
}
