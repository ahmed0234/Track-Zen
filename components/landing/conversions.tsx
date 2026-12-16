import { CircleCheckBig, Eye, ListChecks, MousePointerClick, SlidersHorizontal } from "lucide-react";
import { cn } from "cn";

import { CountryFlag } from "@/components/dashboard/country-flag";

import { Chapter, Panel, Tile, stagger } from "./chapter";
import { LiveDot } from "./live-dot";

type Activity = {
  kind: "view" | "click" | "form";
  title: string;
  detail: string;
  country: string;
  when: string;
};

const ACTIVITY: Activity[] = [
  { kind: "view", title: "Viewed /services", detail: "From Google Search", country: "US", when: "Just now" },
  { kind: "click", title: "Clicked “Call now”", detail: "In the header of /services", country: "US", when: "1 min ago" },
  { kind: "form", title: "Sent “Free quote” form", detail: "On /pricing, from Yelp", country: "CA", when: "4 min ago" },
  { kind: "view", title: "Viewed /book-online", detail: "From Instagram", country: "GB", when: "6 min ago" },
  { kind: "click", title: "Clicked “Book online”", detail: "In the main content of /", country: "US", when: "9 min ago" },
];

const KIND = {
  view: { icon: Eye, tone: "bg-foreground/6 text-muted-foreground", label: "Page view" },
  click: { icon: MousePointerClick, tone: "bg-chart-3/15 text-chart-3", label: "CTA click" },
  form: { icon: CircleCheckBig, tone: "bg-success/15 text-success", label: "Conversion" },
};

const TOP_ACTIONS = [
  { name: "Call now", where: "Header", clicks: 512, share: 100 },
  { name: "Book online", where: "Main content", clicks: 391, share: 76 },
  { name: "Get a quote", where: "Footer", clicks: 243, share: 47 },
];

export function ConversionsChapter() {
  return (
    <Chapter
      id="conversions"
      title="What do visitors do next?"
      description={
        <p>
          See every tap on Call now, Book online or Get a quote, and every form
          that&apos;s sent, with the page and the source that led there.
          TrackZen finds your buttons and forms on its own.
        </p>
      }
      points={[
        {
          icon: ListChecks,
          title: "Only real conversions",
          text: "A form counts when it's sent successfully, not when someone gives up halfway or sees an error.",
        },
        {
          icon: MousePointerClick,
          title: "Clicks kept apart",
          text: "A button click shows interest. A sent form is a conversion. TrackZen never mixes the two.",
        },
        {
          icon: SlidersHorizontal,
          title: "No tagging needed",
          text: "Calls, bookings, quotes and contact forms are recognized automatically. One optional attribute fine-tunes anything.",
        },
      ]}
    >
      <Panel className="grid gap-2.5 xl:grid-cols-[1.25fr_1fr]">
        <Tile className="p-0">
          <div className="flex items-center justify-between gap-3 px-4 pt-4">
            <h3 className="text-sm font-semibold">Recent activity</h3>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <LiveDot />
              14 on the site now
            </span>
          </div>
          <ol className="mt-2 flex flex-col p-2">
            {ACTIVITY.map((item, index) => {
              const kind = KIND[item.kind];
              const Icon = kind.icon;
              return (
                <li
                  key={item.title}
                  className="reveal-fade flex items-center gap-3 rounded-xl px-2 py-2.5"
                  style={stagger(index)}
                >
                  <span
                    className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", kind.tone)}
                  >
                    <Icon className="size-4" aria-hidden />
                    <span className="sr-only">{kind.label}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{item.title}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="truncate">{item.detail}</span>
                      <CountryFlag code={item.country} />
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{item.when}</span>
                </li>
              );
            })}
          </ol>
        </Tile>

        <div className="flex flex-col gap-2.5">
          <Tile>
            <h3 className="text-sm font-semibold">Conversions, last 30 days</h3>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted-foreground">Forms sent</dt>
                <dd className="mt-1 text-2xl font-bold tracking-tight tabular-nums">312</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Conversion rate</dt>
                <dd className="mt-1 text-2xl font-bold tracking-tight tabular-nums">2.5%</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Plus <span className="font-medium text-foreground">1,146 CTA clicks</span>,
              reported on their own as interest, never as conversions.
            </p>
          </Tile>
          <Tile className="flex-1">
            <h3 className="text-sm font-semibold">Most clicked buttons</h3>
            <ul className="mt-3 flex flex-col gap-3">
              {TOP_ACTIONS.map((action, index) => (
                <li key={action.name} className="text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{action.name}</span>
                    <span className="text-muted-foreground tabular-nums">{action.clicks}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/6">
                      <div
                        className="reveal-x h-full rounded-full bg-chart-3"
                        style={{ width: `${action.share}%`, ...stagger(index) }}
                      />
                    </div>
                    <span className="w-24 text-right text-xs text-muted-foreground">{action.where}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Tile>
        </div>
      </Panel>
    </Chapter>
  );
}
