import { io } from "next/cache";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ClipboardCheck,
  Clock,
  Eye,
  Layers,
  LogOut,
  Monitor,
  MousePointer2,
  PauseCircle,
  Plus,
  Radio,
  Smartphone,
  Tablet,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import { BreakdownTabs } from "@/components/dashboard/breakdown-tabs";
import { BarList } from "@/components/dashboard/bar-list";
import { RefreshButton } from "@/components/dashboard/refresh-button";
import { SiteAvatar } from "@/components/dashboard/site-avatar";
import { InfoTip } from "@/components/dashboard/info-tip";
import { Sparkline } from "@/components/dashboard/sparkline";
import { TrackingSnippet } from "@/components/dashboard/tracking-snippet";
import { TrafficChart } from "@/components/dashboard/traffic-chart";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { channelLabel, sourceLabel } from "@/lib/analytics/attribution";
import { dashboardQuery, type TrafficFilter } from "@/lib/analytics/filter";
import { RANGES, type RangeKey } from "@/lib/analytics/ranges";
import {
  getBreakdowns,
  getLiveVisitors,
  getOverview,
  getRecentPageviews,
  getSitesActivity,
  getSources,
  getTopPages,
  hasEvents,
} from "@/lib/dal/analytics";
import { getConversionOverview } from "@/lib/dal/conversions";
import { getEngagement, sessionRates } from "@/lib/dal/engagement";
import { getWorkspaceSites, type OwnedSite } from "@/lib/dal/sites";
import { can, getActiveWorkspace } from "@/lib/dal/workspaces";
import { CountryFlag, VisitorLocation } from "@/components/dashboard/country-flag";
import { TrafficSource, trafficSourceText } from "@/components/dashboard/traffic-source";
import {
  countryName,
  formatCount,
  formatDuration,
  formatPercent,
  relativeChange,
} from "@/lib/format";
import { getAppOrigin, trackingSnippet } from "@/lib/snippet";

// Server Components for the site overview. Each section loads its own data
// and is rendered inside its own <Suspense>, so sections stream in as they
// resolve and a slow query only delays its own card. Report cards take the
// traffic filter (null: all traffic); live cards always show all traffic.

type ReportProps = { site: OwnedSite; range: RangeKey; filter?: TrafficFilter | null };

// ---------------------------------------------------------------------------
// Setup notices

export function SettingsLink({ site }: { site: OwnedSite }) {
  return (
    <Link
      href={`/dashboard/${site.id}/settings`}
      className="font-medium text-primary underline-offset-4 hover:underline"
    >
      Open settings
    </Link>
  );
}

export async function SetupNotice({ site }: { site: OwnedSite }) {
  if (!site.trackPageviews && !site.trackConversions) {
    return (
      <Alert>
        <PauseCircle />
        <AlertTitle>Tracking is paused for {site.domain}</AlertTitle>
        <AlertDescription>
          Page views, CTA clicks and form submissions are all turned off. Your
          existing data stays available. <SettingsLink site={site} />
        </AlertDescription>
      </Alert>
    );
  }

  if (!site.trackPageviews) {
    return (
      <Alert>
        <PauseCircle />
        <AlertTitle>Page view tracking is off</AlertTitle>
        <AlertDescription>
          New page views aren&apos;t recorded, so the numbers below stop at the
          point it was turned off. CTA clicks and form submissions are still
          collected. <SettingsLink site={site} />
        </AlertDescription>
      </Alert>
    );
  }

  if (await hasEvents(site)) return null;

  const snippet = trackingSnippet(await getAppOrigin(), site.trackingId);
  return (
    <Card className="relative isolate">
      <div
        aria-hidden
        className="absolute -top-24 -right-16 -z-10 size-64 rounded-full bg-primary/15 blur-3xl"
      />
      <CardHeader>
        <Badge variant="secondary" className="mb-1">
          Setup
        </Badge>
        <CardTitle className="text-xl font-semibold">
          Install TrackZen on {site.domain}
        </CardTitle>
        <CardDescription className="max-w-2xl">
          Paste this snippet into the <code className="font-mono">&lt;head&gt;</code>{" "}
          of every page. Page views start appearing here within seconds of the
          first visit.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TrackingSnippet snippet={snippet} />
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-3">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner />
          Waiting for the first page view…
        </span>
        <RefreshButton />
      </CardFooter>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// KPI tiles

// `invert`: a rise is bad news (bounce rate).
export function Change({
  value,
  range,
  invert = false,
}: {
  value: number | null;
  range: RangeKey;
  invert?: boolean;
}) {
  const period = `vs previous ${RANGES[range].short}`;
  if (value === null) {
    return (
      <p className="text-xs text-muted-foreground">
        No data for the previous {RANGES[range].short}
      </p>
    );
  }
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-semibold",
          up !== invert ? "text-success" : "text-destructive",
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        <span className="sr-only">{up ? "Up" : "Down"}</span>
        {formatPercent(Math.abs(value))}
      </span>
      {period}
    </p>
  );
}

// One metric: what it is (label, plus a plain-language explanation in
// `hint`), its value, and how it changed.
export function StatCard({
  icon: Icon,
  label,
  hint,
  value,
  footer,
  trend,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  value: string;
  footer: React.ReactNode;
  trend?: number[];
}) {
  return (
    <Card>
      <CardContent className="flex h-full flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-[inset_0_1px_0_oklch(1_0_0/0.18)] ring-1 ring-primary/15">
            <Icon className="size-4.5" aria-hidden />
          </span>
          <span className="min-w-0 truncate text-sm font-medium text-muted-foreground">{label}</span>
          {hint && (
            <span className="ml-auto">
              <InfoTip label={label}>{hint}</InfoTip>
            </span>
          )}
        </div>
        <div className="flex items-end justify-between gap-3">
          <p className="font-heading text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums sm:text-[2rem]">
            {value}
          </p>
          {trend && <Sparkline values={trend} className="hidden h-9 w-24 sm:block" />}
        </div>
        <div className="mt-auto">{footer}</div>
      </CardContent>
    </Card>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

// A rate's change vs the previous period, when both periods have one.
function rateChange(current: number | null, previous: number | null) {
  return current !== null && previous ? relativeChange(current, previous) : null;
}

export async function StatCards({ site, range, filter = null }: ReportProps) {
  const [{ current, previous, series }, sessions, conversions, live] = await Promise.all([
    getOverview(site, range, filter),
    getEngagement(site, range, filter),
    getConversionOverview(site, range, filter),
    getLiveVisitors(site),
  ]);
  const now = sessionRates(sessions.current);
  const before = sessionRates(sessions.previous);
  // Visitors who submitted a form, out of visitors who viewed a page.
  const rate = current.visitors ? Math.min(conversions.current.converters / current.visitors, 1) : null;

  return (
    <>
      <StatCard
        icon={Users}
        label="Visitors"
        hint="Different people who visited your website. Counted once per day per device, without cookies."
        value={formatCount(current.visitors)}
        footer={<Change value={relativeChange(current.visitors, previous.visitors)} range={range} />}
        trend={series.map((point) => point.visitors)}
      />
      <StatCard
        icon={Layers}
        label="Sessions"
        hint="Visits. A visit ends after 30 minutes without activity, so one person can make several."
        value={formatCount(sessions.current.sessions)}
        footer={
          <Change
            value={relativeChange(sessions.current.sessions, sessions.previous.sessions)}
            range={range}
          />
        }
      />
      <StatCard
        icon={Eye}
        label="Page views"
        hint="How many times a page was opened, counting repeat views."
        value={formatCount(current.pageviews)}
        footer={<Change value={relativeChange(current.pageviews, previous.pageviews)} range={range} />}
        trend={series.map((point) => point.pageviews)}
      />
      <StatCard
        icon={Clock}
        label="Avg. session duration"
        hint="How long a visit lasts on average, counting only time the page was open and in use."
        value={now.avgDurationMs === null ? "–" : formatDuration(now.avgDurationMs)}
        footer={
          now.avgDurationMs === null ? (
            <Note>No timing data in this period yet</Note>
          ) : (
            <Change value={rateChange(now.avgDurationMs, before.avgDurationMs)} range={range} />
          )
        }
      />
      <StatCard
        icon={LogOut}
        label="Bounce rate"
        hint="Visits that saw a single page for under 10 seconds and left. Lower usually means visitors found what they wanted."
        value={now.bounceRate === null ? "–" : formatPercent(now.bounceRate)}
        footer={
          now.bounceRate === null ? (
            <Note>Single-page visits under 10 seconds</Note>
          ) : (
            <Change value={rateChange(now.bounceRate, before.bounceRate)} range={range} invert />
          )
        }
      />
      <StatCard
        icon={MousePointer2}
        label="Pages per session"
        hint="How many pages a visit opens on average. Higher means visitors explore more of your site."
        value={now.pagesPerSession === null ? "–" : now.pagesPerSession.toFixed(2)}
        footer={
          now.pagesPerSession === null ? (
            <Note>No sessions in this period yet</Note>
          ) : (
            <Change value={rateChange(now.pagesPerSession, before.pagesPerSession)} range={range} />
          )
        }
      />
      <StatCard
        icon={ClipboardCheck}
        label="Conversions"
        hint="Forms submitted successfully, like contact, quote or booking forms. Button clicks are not counted here."
        value={formatCount(conversions.current.forms)}
        footer={
          <Note>
            {rate === null
              ? "Successful form submissions"
              : `${formatPercent(rate)} of visitors converted`}
          </Note>
        }
        trend={conversions.series.map((point) => point.forms)}
      />
      <StatCard
        icon={Radio}
        label="Live visitors"
        hint="People with your website open right now (active in the last 5 minutes)."
        value={formatCount(live)}
        footer={
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="relative flex size-2">
              {live > 0 && (
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
              )}
              <span
                className={cn(
                  "relative inline-flex size-2 rounded-full",
                  live > 0 ? "bg-success" : "bg-muted-foreground/40",
                )}
              />
            </span>
            {filter ? "All traffic, last 5 minutes" : "In the last 5 minutes"}
          </p>
        }
      />
    </>
  );
}

export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  return Array.from({ length: count }, (_, index) => (
    <Card key={index}>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="size-9 rounded-xl" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-3.5 w-36" />
      </CardContent>
    </Card>
  ));
}

// ---------------------------------------------------------------------------
// Traffic over time

export async function TrafficCard({ site, range, filter = null }: ReportProps) {
  const { current, series } = await getOverview(site, range, filter);
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Traffic</CardTitle>
        <CardDescription>
          {RANGES[range].label}, by {RANGES[range].unit} ({site.timezone})
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TrafficChart series={series} totals={current} />
      </CardContent>
    </Card>
  );
}

export function TrafficCardSkeleton() {
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-48" />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full sm:h-72" />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Traffic sources

// Visitors by channel (each visit's attribution). One series, so one color:
// the bars show proportion and the numbers carry the meaning. Rows filter
// the dashboard to that channel.
export async function SourcesCard({ site, range, filter = null }: ReportProps) {
  const { channels } = await getSources(site, range, filter);
  const total = channels.reduce((sum, item) => sum + item.visitors, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Traffic sources</CardTitle>
        <CardDescription>How visitors arrive, by channel</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {total === 0 ? (
          <EmptyList>No visitors in this period yet</EmptyList>
        ) : (
          <BarList
            labelHeader="Channel"
            valueHeader="Visitors"
            items={channels.map((item) => ({
              key: item.channel ?? "unknown",
              label: (
                <span className="flex items-center gap-2">
                  {channelLabel(item.channel)}
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatPercent(item.visitors / total)}
                  </span>
                </span>
              ),
              title: `${channelLabel(item.channel)}: ${formatCount(item.visitors)} visitors, ${formatCount(item.sessions)} sessions`,
              value: item.visitors,
              href: dashboardQuery(range, { channel: item.channel ?? "unknown", source: null }),
            }))}
          />
        )}
      </CardContent>
      {total > 0 && (
        <CardFooter className="text-xs text-muted-foreground">
          Select a channel to see only its traffic
        </CardFooter>
      )}
    </Card>
  );
}

export function ListCardSkeleton({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-44" />
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} className="h-8" style={{ width: `${100 - index * 12}%` }} />
        ))}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Ranked lists

export function EmptyList({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex flex-1 items-center justify-center py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export async function TopPagesCard({ site, range, filter = null }: ReportProps) {
  const pages = await getTopPages(site, range, filter);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Top pages</CardTitle>
        <CardDescription>Most viewed pages</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {pages.length > 0 ? (
          <BarList
            labelHeader="Page"
            valueHeader="Views"
            items={pages.map((page) => ({
              key: page.value,
              label: page.value,
              title: page.value,
              value: page.count,
            }))}
          />
        ) : (
          <EmptyList>No page views in this period yet</EmptyList>
        )}
      </CardContent>
    </Card>
  );
}

// The specific platforms, campaigns and sites that send visitors.
export async function ReferrersCard({ site, range, filter = null }: ReportProps) {
  const { sources, campaigns, referrers } = await getSources(site, range, filter);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Top sources</CardTitle>
        <CardDescription>The platforms and campaigns that send you visitors</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <BreakdownTabs
          tabs={[
            {
              value: "sources",
              label: "Sources",
              labelHeader: "Source",
              items: sources.map((row) => ({
                key: `${row.source}|${row.channel}`,
                label: <TrafficSource source={row.source} channel={row.channel} />,
                title: trafficSourceText(row.source, row.channel),
                value: row.visitors,
                href: dashboardQuery(range, {
                  channel: row.channel ?? "unknown",
                  source: row.channel && row.channel !== "direct" ? row.source : null,
                }),
              })),
              emptyText: "No visitors in this period yet.",
            },
            {
              value: "campaigns",
              label: "Campaigns",
              labelHeader: "Campaign (utm_campaign)",
              items: campaigns.map((row) => ({
                key: row.value,
                label: row.value,
                title: row.value,
                value: row.visitors,
              })),
              emptyText: "No tagged campaigns in this period. Create tracking links in Settings.",
            },
            {
              value: "referrers",
              label: "Referrers",
              labelHeader: "Referring site",
              items: referrers.map((row) => ({
                key: row.value,
                label: row.value,
                title: row.value,
                value: row.visitors,
              })),
              emptyText: "No referring sites in this period.",
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

export const deviceIcons: Record<string, LucideIcon> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
};

export async function BreakdownCard({ site, range, filter = null }: ReportProps) {
  const { countries, devices, browsers, systems } = await getBreakdowns(site, range, filter);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Audience</CardTitle>
        <CardDescription>Locations and technology</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <BreakdownTabs
          tabs={[
            {
              value: "countries",
              label: "Countries",
              labelHeader: "Country",
              items: countries.map((row) => ({
                key: row.value,
                label: (
                  <span className="flex items-center gap-1.5">
                    <span className="truncate">{countryName(row.value)}</span>
                    <CountryFlag code={row.value} />
                  </span>
                ),
                title: countryName(row.value),
                value: row.count,
              })),
              emptyText:
                "No location data for this period. Countries come from your host's geo headers (built in on Vercel).",
            },
            {
              value: "devices",
              label: "Devices",
              labelHeader: "Device",
              items: devices.map((row) => {
                const Icon = deviceIcons[row.value] ?? Monitor;
                return {
                  key: row.value,
                  label: (
                    <span className="flex items-center gap-2 capitalize">
                      <Icon className="size-4 text-muted-foreground" aria-hidden />
                      {row.value}
                    </span>
                  ),
                  value: row.count,
                };
              }),
            },
            {
              value: "browsers",
              label: "Browsers",
              labelHeader: "Browser",
              items: browsers.map((row) => ({ key: row.value, label: row.value, value: row.count })),
            },
            {
              value: "systems",
              label: "OS",
              labelHeader: "Operating system",
              items: systems.map((row) => ({ key: row.value, label: row.value, value: row.count })),
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Recent activity (live, uncached)

export async function RecentActivityCard({ site }: { site: OwnedSite }) {
  const rows = await getRecentPageviews(site);
  // "Today" is decided per request, never in a prerender or prefetch (see io()).
  await io();
  const now = new Date();
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone: site.timezone });
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: site.timezone,
    hour: "numeric",
    minute: "2-digit",
  });
  const dateTime = new Intl.DateTimeFormat("en-US", {
    timeZone: site.timezone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-semibold">
          Recent activity
          <Badge variant="secondary" className="gap-1.5">
            <span className="size-1.5 rounded-full bg-success" aria-hidden />
            Live
          </Badge>
        </CardTitle>
        <CardDescription>The latest page views as they arrive</CardDescription>
        <CardAction>
          <RefreshButton label="Refresh" />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {rows.length === 0 ? (
          <EmptyList>Page views will show up here as they happen.</EmptyList>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Time</TableHead>
                <TableHead>Page</TableHead>
                <TableHead className="hidden sm:table-cell">Location</TableHead>
                <TableHead className="hidden md:table-cell">Source</TableHead>
                <TableHead className="hidden xl:table-cell">Browser</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const DeviceIcon = deviceIcons[row.device ?? "desktop"] ?? Monitor;
                const today = sameDay.format(row.occurredAt) === sameDay.format(now);
                return (
                  <TableRow key={row.id}>
                    <TableCell className="text-muted-foreground tabular-nums">
                      <time dateTime={row.occurredAt.toISOString()}>
                        {(today ? time : dateTime).format(row.occurredAt)}
                      </time>
                    </TableCell>
                    <TableCell className="max-w-48 truncate font-medium" title={row.pathname}>
                      {row.pathname}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <VisitorLocation
                        country={row.country}
                        city={row.city}
                        unknown="Unknown"
                        textClassName="max-w-44"
                      />
                    </TableCell>
                    <TableCell
                      className="hidden max-w-40 truncate text-muted-foreground md:table-cell"
                      title={trafficSourceText(row.source, row.channel)}
                    >
                      {sourceLabel(row.source, row.channel)}
                    </TableCell>
                    <TableCell className="hidden xl:table-cell">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <DeviceIcon className="size-4" aria-label={row.device ?? "desktop"} />
                        {row.browser ?? "Other"}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// All of the active workspace's websites

export async function WebsitesCard({ currentId }: { currentId: string }) {
  const [workspace, sites] = await Promise.all([getActiveWorkspace(), getWorkspaceSites()]);
  const activity = await getSitesActivity(sites);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">
          {workspace.kind === "personal" ? "Your websites" : "Workspace websites"}
        </CardTitle>
        <CardDescription>Page views, last 7 days</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5">
        {sites.map((site) => (
          <Link
            key={site.id}
            href={`/dashboard/${site.id}`}
            aria-current={site.id === currentId ? "page" : undefined}
            className="group/site flex items-center gap-3 rounded-xl p-2.5 ring-1 ring-transparent transition-colors outline-none hover:bg-muted/60 focus-visible:ring-ring aria-[current=page]:bg-secondary/70 aria-[current=page]:ring-primary/20"
          >
            <SiteAvatar name={site.name} className="size-9 rounded-xl" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold">{site.name}</span>
                {site.trackPageviews || site.trackConversions ? (
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[0.7rem] text-success">
                    Active
                  </Badge>
                ) : (
                  <Badge variant="outline" className="h-4.5 px-1.5 text-[0.7rem]">
                    Paused
                  </Badge>
                )}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {site.domain} · {formatCount(activity[site.id]?.total ?? 0)} views
              </span>
            </span>
            <Sparkline values={activity[site.id]?.daily ?? []} className="w-16" />
            <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover/site:translate-x-0.5" />
          </Link>
        ))}
      </CardContent>
      {can(workspace, "sites:manage") && (
        <CardFooter className="bg-transparent">
          <Button
            variant="outline"
            className="w-full"
            nativeButton={false}
            render={<Link href="/dashboard/new" />}
          >
            <Plus data-icon="inline-start" />
            Add website
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
