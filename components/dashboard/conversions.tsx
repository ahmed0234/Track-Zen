import { io } from "next/cache";
import {
  Briefcase,
  CalendarCheck,
  ClipboardCheck,
  FileText,
  Mail,
  MessagesSquare,
  Monitor,
  MousePointerClick,
  PauseCircle,
  Percent,
  Phone,
  PhoneIncoming,
  Target,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import { BarList } from "@/components/dashboard/bar-list";
import { BreakdownTabs } from "@/components/dashboard/breakdown-tabs";
import { ConversionsChart } from "@/components/dashboard/conversions-chart";
import {
  Change,
  deviceIcons,
  EmptyList,
  SettingsLink,
  StatCard,
} from "@/components/dashboard/overview";
import { RefreshButton } from "@/components/dashboard/refresh-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  KIND_LABELS,
  PLACEMENT_LABELS,
  PLACEMENT_ORDER,
  TYPE_LABELS,
  type ConversionKind,
  type ConversionType,
} from "@/lib/analytics/conversions";
import type { TrafficFilter } from "@/lib/analytics/filter";
import { RANGES, type RangeKey } from "@/lib/analytics/ranges";
import { getOverview, hasEvents } from "@/lib/dal/analytics";
import {
  getConversionBreakdowns,
  getConversionOverview,
  getRecentConversions,
  hasActions,
} from "@/lib/dal/conversions";
import type { OwnedSite } from "@/lib/dal/sites";
import { VisitorLocation } from "@/components/dashboard/country-flag";
import { TrafficSource, trafficSourceText } from "@/components/dashboard/traffic-source";
import { channelLabel, sourceLabel } from "@/lib/analytics/attribution";
import { formatCount, formatPercent, relativeChange } from "@/lib/format";

// Server Components for the Conversions page. Only successful form
// submissions are conversions. CTA clicks (Call now, Book now…) are shown
// beside them as engagement and are never added to conversion counts or the
// conversion rate. Like the overview, each section loads its own data and is
// rendered inside its own <Suspense>, and report cards take the traffic
// filter (applied to each event's own attribution).

type Props = { site: OwnedSite; range: RangeKey; filter?: TrafficFilter | null };

const kindIcons: Record<ConversionKind, LucideIcon> = {
  call: Phone,
  booking: CalendarCheck,
  consultation: MessagesSquare,
  quote: FileText,
  hire: Briefcase,
  contact: Mail,
  callback: PhoneIncoming,
  other: MousePointerClick,
};

// The chart's series colors, reused wherever an event type is named, so the
// two kinds read the same everywhere on the page.
const typeColors: Record<ConversionType, string> = {
  cta_click: "bg-chart-1",
  form_submit: "bg-chart-2",
};

const typeBadgeLabels: Record<ConversionType, string> = {
  cta_click: "CTA click",
  form_submit: "Conversion",
};

function TypeBadge({ type }: { type: ConversionType }) {
  return (
    <Badge variant="outline" className="gap-1.5 font-normal" title={TYPE_LABELS[type]}>
      <span className={cn("size-1.5 rounded-full", typeColors[type])} aria-hidden />
      {typeBadgeLabels[type]}
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Notices

export async function ConversionNotice({ site }: { site: OwnedSite }) {
  if (!site.trackConversions) {
    return (
      <Alert>
        <PauseCircle />
        <AlertTitle>Conversion &amp; CTA tracking is off</AlertTitle>
        <AlertDescription>
          New form submissions and CTA clicks aren&apos;t recorded. Turn it on
          in settings; there&apos;s nothing to install. <SettingsLink site={site} />
        </AlertDescription>
      </Alert>
    );
  }

  if (await hasActions(site)) return null;
  const installed = await hasEvents(site);

  return (
    <Card className="relative isolate">
      <div
        aria-hidden
        className="absolute -top-24 -right-16 -z-10 size-64 rounded-full bg-chart-2/15 blur-3xl"
      />
      <CardHeader>
        <Badge variant="secondary" className="mb-1">
          Ready
        </Badge>
        <CardTitle className="text-xl font-semibold">
          Conversions on {site.domain} will appear here
        </CardTitle>
        <CardDescription className="max-w-2xl">
          {installed
            ? "Your TrackZen snippet already tracks them: there's nothing else to install. "
            : "They're tracked by the same snippet as page views; install it from settings first. "}
          A conversion is a form that&apos;s submitted successfully. Clicks on
          buttons such as Call now, Book now or Get a quote, and on phone,
          email or booking links, are tracked separately as CTA clicks: they
          show interest, but aren&apos;t counted as conversions.
        </CardDescription>
      </CardHeader>
      <CardFooter className="flex-wrap justify-between gap-3">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner />
          Waiting for the first conversion or CTA click…
        </span>
        {installed ? <RefreshButton /> : <SettingsLink site={site} />}
      </CardFooter>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// KPI tiles

export async function ConversionStatCards({ site, range, filter = null }: Props) {
  const [{ current, previous, series }, traffic] = await Promise.all([
    getConversionOverview(site, range, filter),
    getOverview(site, range, filter),
  ]);
  // Visitors who submitted a form, out of visitors who viewed a page. Both
  // counts use the same daily visitor IDs (and the same filter), so the
  // ratio is consistent. CTA clicks never count.
  const visitors = traffic.current.visitors;
  const rate = visitors ? Math.min(current.converters / visitors, 1) : null;
  const previousRate = traffic.previous.visitors
    ? Math.min(previous.converters / traffic.previous.visitors, 1)
    : 0;

  return (
    <>
      <StatCard
        icon={Target}
        label="Conversions"
        value={formatCount(current.forms)}
        footer={<Change value={relativeChange(current.forms, previous.forms)} range={range} />}
        trend={series.map((point) => point.forms)}
      />
      <StatCard
        icon={Percent}
        label="Conversion rate"
        value={rate === null ? "–" : formatPercent(rate)}
        footer={
          rate === null ? (
            <p className="text-xs text-muted-foreground">
              {site.trackPageviews
                ? "No visitors in this period yet"
                : "Needs page view tracking"}
            </p>
          ) : previousRate ? (
            <Change value={relativeChange(rate, previousRate)} range={range} />
          ) : (
            <p className="text-xs text-muted-foreground">
              {formatCount(current.converters)} of {formatCount(visitors)} visitors converted
            </p>
          )
        }
      />
      <StatCard
        icon={ClipboardCheck}
        label="Converting visitors"
        value={formatCount(current.converters)}
        footer={
          <Change value={relativeChange(current.converters, previous.converters)} range={range} />
        }
      />
      <StatCard
        icon={MousePointerClick}
        label="CTA clicks"
        value={formatCount(current.clicks)}
        footer={
          <p className="text-xs text-muted-foreground">
            Engagement, not counted as conversions
          </p>
        }
        trend={series.map((point) => point.clicks)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Conversions over time

export async function ConversionsTrendCard({ site, range, filter = null }: Props) {
  const { current, series } = await getConversionOverview(site, range, filter);
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Conversions and CTA clicks</CardTitle>
        <CardDescription>
          {RANGES[range].label}, by {RANGES[range].unit} ({site.timezone})
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ConversionsChart series={series} totals={current} />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Ranked lists

type DetailItem = {
  key: string;
  title: string;
  icon?: LucideIcon;
  meta?: React.ReactNode;
  value: number;
};

// Ranked list with a second line of detail per row. One series, one color:
// the bar only shows proportion; the text carries the meaning.
function DetailList({
  items,
  labelHeader,
  valueHeader,
}: {
  items: DetailItem[];
  labelHeader: string;
  valueHeader: string;
}) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-2 pb-1 text-xs font-medium text-muted-foreground">
        <span>{labelHeader}</span>
        <span>{valueHeader}</span>
      </div>
      <ul className="flex flex-col gap-1">
        {items.map(({ key, title, icon: Icon, meta, value }) => (
          <li
            key={key}
            className="relative flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm"
          >
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 rounded-md bg-primary/10 transition-[width] duration-500"
              style={{ width: `${Math.max((value / max) * 100, 2)}%` }}
            />
            <span className="relative flex min-w-0 items-center gap-2.5">
              {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium" title={title}>
                  {title}
                </span>
                {meta && <span className="truncate text-xs text-muted-foreground">{meta}</span>}
              </span>
            </span>
            <span className="relative shrink-0 font-medium tabular-nums">{formatCount(value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Rows whose value is conversions show their CTA clicks beside it.
function clicksMeta(clicks: number) {
  return clicks ? `${formatCount(clicks)} CTA ${clicks === 1 ? "click" : "clicks"}` : null;
}

export async function TopCtasCard({ site, range, filter = null }: Props) {
  const { ctas } = await getConversionBreakdowns(site, range, filter);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">CTA clicks</CardTitle>
        <CardDescription>
          Most clicked call, booking and contact buttons. Engagement, not conversions
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {ctas.length > 0 ? (
          <DetailList
            labelHeader="CTA"
            valueHeader="Clicks"
            items={ctas.map((cta) => ({
              key: `${cta.kind}:${cta.label}`,
              title: cta.label,
              icon: kindIcons[cta.kind],
              meta: [
                KIND_LABELS[cta.kind],
                cta.placements
                  .toSorted((a, b) => PLACEMENT_ORDER.indexOf(a) - PLACEMENT_ORDER.indexOf(b))
                  .map((placement) => PLACEMENT_LABELS[placement])
                  .join(", "),
              ]
                .filter(Boolean)
                .join(" · "),
              value: cta.clicks,
            }))}
          />
        ) : (
          <EmptyList>No CTA clicks in this period yet</EmptyList>
        )}
      </CardContent>
    </Card>
  );
}

export async function TopFormsCard({ site, range, filter = null }: Props) {
  const { forms } = await getConversionBreakdowns(site, range, filter);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Conversions by form</CardTitle>
        <CardDescription>Successful submissions per form</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {forms.length > 0 ? (
          <DetailList
            labelHeader="Form"
            valueHeader="Conversions"
            items={forms.map((form) => ({
              key: form.label,
              title: form.label,
              icon: ClipboardCheck,
              meta: [
                form.kind && form.kind !== "other" ? KIND_LABELS[form.kind] : null,
                `on ${form.pages} ${form.pages === 1 ? "page" : "pages"}`,
              ]
                .filter(Boolean)
                .join(" · "),
              value: form.submissions,
            }))}
          />
        ) : (
          <EmptyList>No form submissions in this period yet</EmptyList>
        )}
      </CardContent>
    </Card>
  );
}

// Where on the page visitors convert, and where they click CTAs, one tab
// each so the two are never added together. The main page areas are always
// listed, so an empty header or footer shows as zero instead of vanishing.
export async function PlacementsCard({ site, range, filter = null }: Props) {
  const { placements } = await getConversionBreakdowns(site, range, filter);
  const byPlacement = new Map(placements.map((row) => [row.value, row]));
  const rows = PLACEMENT_ORDER.filter(
    (placement) =>
      ["header", "main", "footer"].includes(placement) || byPlacement.has(placement),
  ).map((placement) => ({
    placement,
    clicks: byPlacement.get(placement)?.clicks ?? 0,
    forms: byPlacement.get(placement)?.forms ?? 0,
  }));
  const tab = (metric: "forms" | "clicks") =>
    rows
      .filter((row) => row[metric] > 0 || ["header", "main", "footer"].includes(row.placement))
      .toSorted((a, b) => b[metric] - a[metric])
      .map((row) => ({
        key: row.placement,
        label: PLACEMENT_LABELS[row.placement],
        title: PLACEMENT_LABELS[row.placement],
        value: row[metric],
      }));
  const total = rows.reduce((sum, row) => sum + row.clicks + row.forms, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">By location</CardTitle>
        <CardDescription>Where on the page visitors convert and click</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {total === 0 ? (
          <EmptyList>No conversions or CTA clicks in this period yet</EmptyList>
        ) : (
          <BreakdownTabs
            tabs={[
              {
                value: "forms",
                label: "Conversions",
                labelHeader: "Location",
                valueHeader: "Conversions",
                items: tab("forms"),
              },
              {
                value: "clicks",
                label: "CTA clicks",
                labelHeader: "Location",
                valueHeader: "Clicks",
                items: tab("clicks"),
              },
            ]}
          />
        )}
      </CardContent>
    </Card>
  );
}

export async function ActionsCard({ site, range, filter = null }: Props) {
  const { kinds, pages } = await getConversionBreakdowns(site, range, filter);
  const pageItems = pages.map((page) => ({
    key: page.value,
    label: (
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate">{page.value}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{clicksMeta(page.clicks)}</span>
      </span>
    ),
    title: page.value,
    value: page.forms,
  }));
  const kindItems = kinds.map((row) => {
    const Icon = kindIcons[row.value];
    return {
      key: row.value,
      title: KIND_LABELS[row.value],
      label: (
        <span className="flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" aria-hidden />
          {KIND_LABELS[row.value]}
          <span className="text-xs text-muted-foreground">{clicksMeta(row.clicks)}</span>
        </span>
      ),
      value: row.forms,
    };
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Pages &amp; actions</CardTitle>
        <CardDescription>Where visitors convert, and what they ask for</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <BreakdownTabs
          tabs={[
            {
              value: "pages",
              label: "Pages",
              labelHeader: "Page",
              valueHeader: "Conversions",
              items: pageItems,
              emptyText: "No conversions or CTA clicks in this period yet",
            },
            {
              value: "actions",
              label: "Actions",
              labelHeader: "Action",
              valueHeader: "Conversions",
              items: kindItems,
              emptyText: "No conversions or CTA clicks in this period yet",
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Attribution: which sources and campaigns bring conversions. Each conversion
// is attributed on ingestion to the visit it happened in.

export async function ConversionSourcesCard({ site, range, filter = null }: Props) {
  const { sources, channels } = await getConversionBreakdowns(site, range, filter);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">By source</CardTitle>
        <CardDescription>The platforms and channels that bring conversions</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <BreakdownTabs
          tabs={[
            {
              value: "sources",
              label: "Sources",
              labelHeader: "Source",
              valueHeader: "Conversions",
              items: sources.map((row) => ({
                key: `${row.value}|${row.channel}`,
                title: trafficSourceText(row.value, row.channel),
                label: (
                  <span className="flex min-w-0 items-center gap-2">
                    <TrafficSource source={row.value} channel={row.channel} />
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {clicksMeta(row.clicks)}
                    </span>
                  </span>
                ),
                value: row.forms,
              })),
              emptyText: "No conversions or CTA clicks in this period yet",
            },
            {
              value: "channels",
              label: "Channels",
              labelHeader: "Channel",
              valueHeader: "Conversions",
              items: channels.map((row) => ({
                key: row.value ?? "unknown",
                title: channelLabel(row.value),
                label: (
                  <span className="flex items-center gap-2">
                    {channelLabel(row.value)}
                    <span className="text-xs text-muted-foreground">{clicksMeta(row.clicks)}</span>
                  </span>
                ),
                value: row.forms,
              })),
              emptyText: "No conversions or CTA clicks in this period yet",
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

export async function ConversionCampaignsCard({ site, range, filter = null }: Props) {
  const { campaigns } = await getConversionBreakdowns(site, range, filter);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Campaigns</CardTitle>
        <CardDescription>Conversions from links tagged with utm_campaign</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {campaigns.length > 0 ? (
          <BarList
            labelHeader="Campaign"
            valueHeader="Conversions"
            items={campaigns.map((row) => ({
              key: row.value,
              title: row.value,
              label: (
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{row.value}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {clicksMeta(row.clicks)}
                  </span>
                </span>
              ),
              value: row.forms,
            }))}
          />
        ) : (
          <EmptyList>
            No conversions from tagged campaigns in this period.{" "}
            <SettingsLink site={site} /> to create tracking links.
          </EmptyList>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Recent conversions (live, uncached)

export async function RecentConversionsCard({ site }: { site: OwnedSite }) {
  const rows = await getRecentConversions(site);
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-semibold">
          Recent conversions &amp; CTA clicks
          <Badge variant="secondary" className="gap-1.5">
            <span className="size-1.5 rounded-full bg-success" aria-hidden />
            Live
          </Badge>
        </CardTitle>
        <CardDescription>
          The latest form submissions (conversions) and CTA clicks, from all traffic
        </CardDescription>
        <CardAction>
          <RefreshButton label="Refresh" />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {rows.length === 0 ? (
          <EmptyList>Conversions and CTA clicks will show up here as they happen.</EmptyList>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Time</TableHead>
                <TableHead>Conversion</TableHead>
                <TableHead className="hidden sm:table-cell">Location</TableHead>
                <TableHead className="hidden md:table-cell">Page</TableHead>
                <TableHead className="hidden lg:table-cell">Source</TableHead>
                <TableHead className="hidden xl:table-cell">Visitor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const today = sameDay.format(row.occurredAt) === sameDay.format(now);
                const DeviceIcon = deviceIcons[row.device ?? "desktop"] ?? Monitor;
                const KindIcon = kindIcons[row.kind ?? "other"];
                return (
                  <TableRow key={row.id}>
                    <TableCell className="align-top text-muted-foreground tabular-nums">
                      <time dateTime={row.occurredAt.toISOString()}>
                        {(today ? time : dateTime).format(row.occurredAt)}
                      </time>
                    </TableCell>
                    <TableCell className="max-w-56">
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="flex min-w-0 items-center gap-2 font-medium">
                          <KindIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          <span className="truncate" title={row.target ?? row.label ?? undefined}>
                            {row.label ?? "Unnamed"}
                          </span>
                        </span>
                        <span>
                          <TypeBadge type={row.type} />
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden max-w-40 align-top sm:table-cell">
                      <span className="flex flex-col">
                        <span>{row.placement ? PLACEMENT_LABELS[row.placement] : "Unknown"}</span>
                        {row.section && (
                          <span className="truncate text-xs text-muted-foreground" title={row.section}>
                            {row.section}
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell
                      className="hidden max-w-40 truncate align-top md:table-cell"
                      title={row.pathname}
                    >
                      {row.pathname}
                    </TableCell>
                    <TableCell
                      className="hidden max-w-44 align-top lg:table-cell"
                      title={trafficSourceText(row.source, row.channel)}
                    >
                      <span className="flex flex-col">
                        <span className="truncate">{sourceLabel(row.source, row.channel)}</span>
                        {row.channel && sourceLabel(row.source, row.channel) !== channelLabel(row.channel) && (
                          <span className="truncate text-xs text-muted-foreground">
                            {channelLabel(row.channel)}
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="hidden align-top xl:table-cell">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <DeviceIcon className="size-4 shrink-0" aria-label={row.device ?? "desktop"} />
                        <VisitorLocation
                          country={row.country}
                          city={row.city}
                          unknown="Unknown location"
                          textClassName="max-w-36"
                        />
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
