import { io } from "next/cache";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Eye,
  Layers,
  Monitor,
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
import { CHANNELS } from "@/lib/analytics/channels";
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
import { getMySites, type OwnedSite } from "@/lib/dal/sites";
import { countryName, formatCount, formatPercent, relativeChange } from "@/lib/format";
import { getAppOrigin, trackingSnippet } from "@/lib/snippet";

// Server Components for the site overview. Each section loads its own data
// and is rendered inside its own <Suspense>, so sections stream in as they
// resolve and a slow query only delays its own card.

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

export function Change({ value, range }: { value: number | null; range: RangeKey }) {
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
          up ? "text-success" : "text-destructive",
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

export function StatCard({
  icon: Icon,
  label,
  value,
  footer,
  trend,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  footer: React.ReactNode;
  trend?: number[];
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Icon className="size-4.5" />
          </span>
          <span className="text-sm leading-tight text-muted-foreground">{label}</span>
        </div>
        <div className="flex items-end justify-between gap-3">
          <p className="font-heading text-2xl leading-none font-semibold tracking-tight tabular-nums sm:text-3xl">
            {value}
          </p>
          {trend && <Sparkline values={trend} className="hidden h-8 w-24 sm:block" />}
        </div>
        {footer}
      </CardContent>
    </Card>
  );
}

export async function StatCards({ site, range }: { site: OwnedSite; range: RangeKey }) {
  const [{ current, previous, series }, live] = await Promise.all([
    getOverview(site, range),
    getLiveVisitors(site),
  ]);
  const perVisitor = current.visitors ? current.pageviews / current.visitors : 0;
  const previousPerVisitor = previous.visitors ? previous.pageviews / previous.visitors : 0;

  return (
    <>
      <StatCard
        icon={Users}
        label="Visitors"
        value={formatCount(current.visitors)}
        footer={<Change value={relativeChange(current.visitors, previous.visitors)} range={range} />}
        trend={series.map((point) => point.visitors)}
      />
      <StatCard
        icon={Eye}
        label="Page views"
        value={formatCount(current.pageviews)}
        footer={<Change value={relativeChange(current.pageviews, previous.pageviews)} range={range} />}
        trend={series.map((point) => point.pageviews)}
      />
      <StatCard
        icon={Layers}
        label="Views per visitor"
        value={perVisitor.toFixed(2)}
        footer={
          <Change
            value={previousPerVisitor ? relativeChange(perVisitor, previousPerVisitor) : null}
            range={range}
          />
        }
      />
      <StatCard
        icon={Radio}
        label="Live visitors"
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
            In the last 5 minutes
          </p>
        }
      />
    </>
  );
}

export function StatCardsSkeleton() {
  return Array.from({ length: 4 }, (_, index) => (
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

export async function TrafficCard({ site, range }: { site: OwnedSite; range: RangeKey }) {
  const { current, series } = await getOverview(site, range);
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

const channelColors = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4"];

export async function SourcesCard({ site, range }: { site: OwnedSite; range: RangeKey }) {
  const { channels } = await getSources(site, range);
  const total = channels.reduce((sum, item) => sum + item.visitors, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Traffic sources</CardTitle>
        <CardDescription>Where your visitors come from</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-6">
        {total === 0 ? (
          <p className="flex flex-1 items-center justify-center py-10 text-sm text-muted-foreground">
            No visitors in this period yet
          </p>
        ) : (
          <>
            {/* Part-to-whole as one segmented bar; the list below labels
                every segment, so color is never the only cue. */}
            <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {channels.map(
                (item, index) =>
                  item.visitors > 0 && (
                    <div
                      key={item.channel}
                      className={cn("h-full first:rounded-l-full last:rounded-r-full", channelColors[index])}
                      style={{ width: `${(item.visitors / total) * 100}%` }}
                    />
                  ),
              )}
            </div>
            <ul className="flex flex-col gap-3">
              {channels.map((item, index) => (
                <li key={item.channel} className="flex items-center gap-3 text-sm">
                  <span className={cn("size-2.5 shrink-0 rounded-full", channelColors[index])} aria-hidden />
                  <span className="flex-1">{CHANNELS[index]}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatCount(item.visitors)}
                  </span>
                  <span className="w-14 text-right font-medium tabular-nums">
                    {formatPercent(item.visitors / total)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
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

export async function TopPagesCard({ site, range }: { site: OwnedSite; range: RangeKey }) {
  const pages = await getTopPages(site, range);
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

export async function ReferrersCard({ site, range }: { site: OwnedSite; range: RangeKey }) {
  const { referrers } = await getSources(site, range);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Top referrers</CardTitle>
        <CardDescription>Sites that send you visitors</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {referrers.length > 0 ? (
          <BarList
            labelHeader="Source"
            valueHeader="Visitors"
            items={referrers.map((referrer) => ({
              key: referrer.value,
              label: referrer.value,
              title: referrer.value,
              value: referrer.count,
            }))}
          />
        ) : (
          <EmptyList>No referrals in this period. Direct visits are counted under Traffic sources.</EmptyList>
        )}
      </CardContent>
    </Card>
  );
}

export const deviceIcons: Record<string, LucideIcon> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
};

export async function BreakdownCard({ site, range }: { site: OwnedSite; range: RangeKey }) {
  const { countries, devices, browsers, systems } = await getBreakdowns(site, range);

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
                label: countryName(row.value),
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
                    <TableCell className="hidden max-w-44 truncate sm:table-cell">
                      {row.country
                        ? [row.city, countryName(row.country)].filter(Boolean).join(", ")
                        : "Unknown"}
                    </TableCell>
                    <TableCell className="hidden max-w-36 truncate text-muted-foreground md:table-cell">
                      {row.referrerHost ?? "Direct"}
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
// All of the user's websites

export async function WebsitesCard({ currentId }: { currentId: string }) {
  const sites = await getMySites();
  const activity = await getSitesActivity(sites);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Your websites</CardTitle>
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
    </Card>
  );
}
