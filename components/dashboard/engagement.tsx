import { BarList } from "@/components/dashboard/bar-list";
import { EmptyList } from "@/components/dashboard/overview";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TrafficFilter } from "@/lib/analytics/filter";
import type { RangeKey } from "@/lib/analytics/ranges";
import {
  DURATION_BUCKETS,
  getEngagement,
  getPageEngagement,
  sessionRates,
  type ScrollTotals,
} from "@/lib/dal/engagement";
import type { OwnedSite } from "@/lib/dal/sites";
import { formatCount, formatDuration, formatPercent } from "@/lib/format";

// Engagement cards for the overview: session duration, scroll depth, and
// time and scroll per page. Each loads its own data inside its own
// <Suspense>, like the other overview sections.

type Props = { site: OwnedSite; range: RangeKey; filter: TrafficFilter | null };

export async function SessionDurationCard({ site, range, filter }: Props) {
  const { current, durations } = await getEngagement(site, range, filter);
  const { avgDurationMs, bounceRate } = sessionRates(current);
  const labels = new Map(DURATION_BUCKETS.map((bucket) => [bucket.key, bucket.label]));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Session duration</CardTitle>
        <CardDescription>Time visitors spend on the site per visit</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {avgDurationMs === null ? (
          <EmptyList>
            No timing data in this period yet. It&apos;s recorded when visitors
            leave or hide a page.
          </EmptyList>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-muted/50 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">Average</dt>
                <dd className="font-heading text-2xl font-semibold tabular-nums">
                  {formatDuration(avgDurationMs)}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/50 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">Bounce rate</dt>
                <dd className="font-heading text-2xl font-semibold tabular-nums">
                  {bounceRate === null ? "–" : formatPercent(bounceRate)}
                </dd>
              </div>
            </dl>
            <BarList
              labelHeader="Duration"
              valueHeader="Sessions"
              items={durations.map((row) => ({
                key: row.key,
                label: labels.get(row.key),
                title: labels.get(row.key),
                value: row.sessions,
              }))}
            />
          </>
        )}
      </CardContent>
      {avgDurationMs !== null && (
        <CardFooter className="text-xs text-muted-foreground">
          Engaged time (visible tab, paused after 5 minutes idle), from{" "}
          {formatCount(current.measured)} {current.measured === 1 ? "session" : "sessions"} with
          timing data
        </CardFooter>
      )}
    </Card>
  );
}

const MILESTONES = [
  { key: "reached25", label: "25% of the page" },
  { key: "reached50", label: "50% of the page" },
  { key: "reached75", label: "75% of the page" },
  { key: "reached100", label: "The end (100%)" },
] as const satisfies { key: keyof ScrollTotals; label: string }[];

export async function ScrollDepthCard({ site, range, filter }: Props) {
  const { scroll } = await getEngagement(site, range, filter);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Scroll depth</CardTitle>
        <CardDescription>How far down visitors read, per page view</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {scroll.measured === 0 ? (
          <EmptyList>No scroll data in this period yet</EmptyList>
        ) : (
          <ScrollMilestones scroll={scroll} />
        )}
      </CardContent>
      {scroll.measured > 0 && (
        <CardFooter className="text-xs text-muted-foreground">
          Share of {formatCount(scroll.measured)} page{" "}
          {scroll.measured === 1 ? "view" : "views"} with scroll data. Pages that
          fit on screen count as read to the end.
        </CardFooter>
      )}
    </Card>
  );
}

// Each milestone's share of measured page views. A funnel: every bar is at
// most the one above it.
export function ScrollMilestones({ scroll }: { scroll: ScrollTotals }) {
  return (
    <BarList
      labelHeader="Scrolled to at least"
      valueHeader="Page views"
      items={MILESTONES.map(({ key, label }) => {
        const share = scroll[key] / scroll.measured;
        return {
          key,
          label: (
            <span className="flex items-center gap-2">
              {label}
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatCount(scroll[key])}
              </span>
            </span>
          ),
          title: `${label}: ${formatCount(scroll[key])} of ${formatCount(scroll.measured)}`,
          // Bars are relative to all measured page views, not the largest row.
          value: share,
          display: formatPercent(share),
        };
      })}
      max={1}
    />
  );
}

// Top pages with their engagement: views, average time on page and the share
// scrolled at least 75%.
export async function TopPagesEngagementCard({ site, range, filter }: Props) {
  const pages = await getPageEngagement(site, range, filter);
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Top pages</CardTitle>
        <CardDescription>Most viewed pages, with time on page and scroll depth</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {pages.length === 0 ? (
          <EmptyList>No page views in this period yet</EmptyList>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Page</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="text-right">Avg. time</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Scrolled 75%+</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.map((page) => (
                <TableRow key={page.pathname}>
                  <TableCell className="max-w-56 truncate font-medium" title={page.pathname}>
                    {page.pathname}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(page.views)}</TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    {page.avgEngagedMs === null ? "–" : formatDuration(page.avgEngagedMs)}
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                    {page.measured ? formatPercent(page.reached75 / page.measured) : "–"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
