import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "cn";

import { EmptyList } from "@/components/dashboard/overview";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { channelLabel, sourceLabel } from "@/lib/analytics/attribution";
import { dashboardQuery, type TrafficFilter } from "@/lib/analytics/filter";
import { RANGES, type RangeKey } from "@/lib/analytics/ranges";
import {
  getSourceComparison,
  sessionRates,
  type ComparedSource,
  type SourceMetrics,
} from "@/lib/dal/engagement";
import type { OwnedSite } from "@/lib/dal/sites";
import {
  formatCount,
  formatDuration,
  formatPercent,
  relativeChange,
} from "@/lib/format";

// The Sources page: every channel and platform side by side, with traffic,
// engagement and conversions, so sources can be compared directly. Names
// link to the overview filtered to that source.

type Props = { site: OwnedSite; range: RangeKey; filter: TrafficFilter | null };

function ChangeCell({ current, previous }: { current: number; previous: number }) {
  const change = relativeChange(current, previous);
  if (change === null) {
    return <span className="text-muted-foreground">{current ? "New" : "–"}</span>;
  }
  const up = change >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-end gap-0.5 font-medium",
        up ? "text-success" : "text-destructive",
      )}
      title={`${formatCount(previous)} sessions in the previous period`}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{up ? "Up" : "Down"}</span>
      {formatPercent(Math.abs(change))}
    </span>
  );
}

function MetricCells({ row }: { row: SourceMetrics }) {
  const { avgDurationMs, bounceRate, pagesPerSession } = sessionRates(row);
  const conversionRate = row.visitors ? Math.min(row.converters / row.visitors, 1) : null;
  const muted = "text-right tabular-nums text-muted-foreground";
  return (
    <>
      <TableCell className="text-right tabular-nums">{formatCount(row.visitors)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatCount(row.sessions)}</TableCell>
      <TableCell className="text-right text-xs tabular-nums">
        <ChangeCell current={row.sessions} previous={row.previousSessions} />
      </TableCell>
      <TableCell className={muted}>
        {pagesPerSession === null ? "–" : pagesPerSession.toFixed(2)}
      </TableCell>
      <TableCell className={muted}>
        {avgDurationMs === null ? "–" : formatDuration(avgDurationMs)}
      </TableCell>
      <TableCell className={muted}>
        {bounceRate === null ? "–" : formatPercent(bounceRate)}
      </TableCell>
      <TableCell className={muted}>{formatCount(row.clicks)}</TableCell>
      <TableCell className="text-right font-medium tabular-nums">
        {formatCount(row.conversions)}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {conversionRate === null ? "–" : formatPercent(conversionRate)}
      </TableCell>
    </>
  );
}

function ComparisonTable({
  label,
  rows,
  total,
  range,
  siteId,
}: {
  label: string;
  rows: (ComparedSource & { name: string; detail?: string; filter: TrafficFilter })[];
  total?: SourceMetrics;
  range: RangeKey;
  siteId: string;
}) {
  return (
    <Table className="min-w-[56rem]">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>{label}</TableHead>
          <TableHead className="text-right">Visitors</TableHead>
          <TableHead className="text-right">Sessions</TableHead>
          <TableHead className="text-right">
            <abbr title={`Sessions vs the previous ${RANGES[range].short}`} className="no-underline">
              Change
            </abbr>
          </TableHead>
          <TableHead className="text-right">Pages / session</TableHead>
          <TableHead className="text-right">Avg. duration</TableHead>
          <TableHead className="text-right">Bounce rate</TableHead>
          <TableHead className="text-right">CTA clicks</TableHead>
          <TableHead className="text-right">Conversions</TableHead>
          <TableHead className="text-right">Conv. rate</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={`${row.channel}|${row.source}`}>
            <TableCell className="max-w-64">
              <Link
                href={`/dashboard/${siteId}${dashboardQuery(range, row.filter)}`}
                className="flex min-w-0 flex-col font-medium underline-offset-4 hover:text-primary hover:underline"
                title={`Show the overview for ${row.name} only`}
              >
                <span className="truncate">{row.name}</span>
                {row.detail && (
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    {row.detail}
                  </span>
                )}
              </Link>
            </TableCell>
            <MetricCells row={row} />
          </TableRow>
        ))}
      </TableBody>
      {total && (
        <TableFooter>
          <TableRow className="hover:bg-transparent">
            <TableCell className="font-semibold">Total</TableCell>
            <MetricCells row={total} />
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}

export async function SourceComparisonCards({ site, range, filter }: Props) {
  const { channels, sources, total } = await getSourceComparison(site, range, filter);
  const channelRows = channels.map((row) => ({
    ...row,
    name: channelLabel(row.channel),
    filter: { channel: row.channel ?? "unknown", source: null } satisfies TrafficFilter,
  }));
  const sourceRows = sources.map((row) => ({
    ...row,
    name: sourceLabel(row.source, row.channel),
    detail:
      row.channel && sourceLabel(row.source, row.channel) !== channelLabel(row.channel)
        ? channelLabel(row.channel)
        : undefined,
    filter: {
      channel: row.channel ?? "unknown",
      source: row.channel && row.channel !== "direct" ? row.source : null,
    } satisfies TrafficFilter,
  }));
  const empty = total.sessions === 0 && total.clicks === 0 && total.conversions === 0;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">By channel</CardTitle>
          <CardDescription>
            Direct, search, social, email, business listings and other channels, compared
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          {empty ? (
            <EmptyList>No visits in this period yet</EmptyList>
          ) : (
            <ComparisonTable
              label="Channel"
              rows={channelRows}
              total={total}
              range={range}
              siteId={site.id}
            />
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">By source</CardTitle>
          <CardDescription>
            Each platform and referring site: Google Ads, Instagram, Yelp, a partner&apos;s blog…
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          {empty ? (
            <EmptyList>No visits in this period yet</EmptyList>
          ) : (
            <ComparisonTable label="Source" rows={sourceRows} range={range} siteId={site.id} />
          )}
        </CardContent>
      </Card>
    </>
  );
}
