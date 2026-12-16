import "server-only";

import { and, eq, gte, lt, sql } from "drizzle-orm";

import { events } from "@/db/schema";
import type { Channel } from "@/lib/analytics/attribution";
import type { TrafficFilter } from "@/lib/analytics/filter";
import type { RangeKey } from "@/lib/analytics/ranges";
import {
  cacheStats,
  currentPeriod,
  previousPeriod,
  statsKey,
  type StatsKey,
} from "@/lib/dal/analytics";
import { attributedTo } from "@/lib/dal/conversions";
import {
  attributionMatches,
  BOUNCE_UNDER_MS,
  sessionCtes,
  type Period,
} from "@/lib/dal/sessions";
import type { OwnedSite } from "@/lib/dal/sites";
import { getDb } from "@/lib/db";

// Engagement analytics: sessions (count, duration, bounce rate, pages per
// session), scroll depth and time on page, and the source comparison. Built
// on the sessions of lib/dal/sessions.ts; same caching and ownership rules
// as lib/dal/analytics.ts.

// ---------------------------------------------------------------------------
// Sessions

export type SessionTotals = {
  sessions: number;
  visitors: number;
  // Page views of these sessions.
  pageviews: number;
  // Sessions with timing data, and their total engaged time: the average
  // duration is engagedMs / measured.
  measured: number;
  engagedMs: number;
  // Sessions whose bounce status is known, and the bounces among them.
  bounceBase: number;
  bounces: number;
};

// Derived session metrics; null when there's nothing to base them on.
export function sessionRates(totals: SessionTotals) {
  return {
    avgDurationMs: totals.measured ? totals.engagedMs / totals.measured : null,
    bounceRate: totals.bounceBase ? totals.bounces / totals.bounceBase : null,
    pagesPerSession: totals.sessions ? totals.pageviews / totals.sessions : null,
  };
}

export const DURATION_BUCKETS = [
  { key: "lt10s", label: "Under 10s", maxMs: 10_000 },
  { key: "10-30s", label: "10–30s", maxMs: 30_000 },
  { key: "30-60s", label: "30s–1m", maxMs: 60_000 },
  { key: "1-3m", label: "1–3m", maxMs: 180_000 },
  { key: "3-10m", label: "3–10m", maxMs: 600_000 },
  { key: "10-30m", label: "10–30m", maxMs: 1_800_000 },
  { key: "30m+", label: "30m+", maxMs: null },
] as const;

export type DurationKey = (typeof DURATION_BUCKETS)[number]["key"];

export type ScrollTotals = {
  // Page views with a scroll report, and how many reached each milestone.
  measured: number;
  reached25: number;
  reached50: number;
  reached75: number;
  reached100: number;
};

export type EngagementStats = {
  current: SessionTotals;
  previous: SessionTotals;
  // Measured sessions by duration, in DURATION_BUCKETS order.
  durations: { key: DurationKey; sessions: number }[];
  scroll: ScrollTotals;
  previousScroll: ScrollTotals;
};

const sessionTotalsSql = sql.raw(`json_build_object(
  'sessions', count(*)::int,
  'visitors', count(distinct visitor_id)::int,
  'pageviews', coalesce(sum(pageviews), 0)::int,
  'measured', count(*) filter (where measured > 0)::int,
  'engagedMs', coalesce(sum(engaged_ms) filter (where measured > 0), 0)::float8,
  'bounceBase', count(*) filter (where pageviews > 1 or measured > 0)::int,
  'bounces', count(*) filter (where pageviews = 1 and measured > 0 and engaged_ms < ${BOUNCE_UNDER_MS})::int
)`);

const scrollTotalsSql = sql.raw(`json_build_object(
  'measured', count(scroll_depth)::int,
  'reached25', count(*) filter (where scroll_depth >= 25)::int,
  'reached50', count(*) filter (where scroll_depth >= 50)::int,
  'reached75', count(*) filter (where scroll_depth >= 75)::int,
  'reached100', count(*) filter (where scroll_depth >= 100)::int
)`);

// Duration bucket of a measured session, as SQL. Labels are trusted literals.
const durationBucketSql = sql.raw(
  `case ${DURATION_BUCKETS.filter((bucket) => bucket.maxMs !== null)
    .map((bucket) => `when engaged_ms < ${bucket.maxMs} then '${bucket.key}'`)
    .join(" ")} else '30m+' end`,
);

type PeriodStats = {
  totals: SessionTotals;
  scroll: ScrollTotals;
  durations: { key: DurationKey; sessions: number }[] | null;
};

async function periodStats(key: StatsKey, period: Period, withDurations: boolean) {
  const [row] = await getDb().execute<PeriodStats>(
    sql`${sessionCtes(key.siteId, period)},
    matched as (
      select * from s
      where started_at >= ${period.from} and ${attributionMatches(key.filter, "s")}
    )
    select
      (select ${sessionTotalsSql} from matched) as totals,
      (select ${scrollTotalsSql} from t
        where occurred_at >= ${period.from} and ${attributionMatches(key.filter, "t")}) as scroll,
      ${
        withDurations
          ? sql`(select json_agg(d) from (
              select ${durationBucketSql} as key, count(*)::int as sessions
              from matched where measured > 0 group by 1
            ) d)`
          : sql`null`
      } as durations`,
    "objects",
  );
  return row;
}

export async function getEngagement(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return engagement(await statsKey(site, range, filter));
}

async function engagement(key: StatsKey): Promise<EngagementStats> {
  "use cache";
  cacheStats(key.siteId);

  const [current, previous] = await Promise.all([
    periodStats(key, currentPeriod(key), true),
    periodStats(key, previousPeriod(key), false),
  ]);
  const counts = new Map((current.durations ?? []).map((row) => [row.key, row.sessions]));
  return {
    current: current.totals,
    previous: previous.totals,
    durations: DURATION_BUCKETS.map(({ key: bucket }) => ({
      key: bucket,
      sessions: counts.get(bucket) ?? 0,
    })),
    scroll: current.scroll,
    previousScroll: previous.scroll,
  };
}

// ---------------------------------------------------------------------------
// Pages: time on page and scroll depth per page

export type PageEngagement = {
  pathname: string;
  views: number;
  // Page views with an engagement report, their average engaged time, and
  // how many were scrolled at least 75%.
  measured: number;
  avgEngagedMs: number | null;
  reached75: number;
};

export async function getPageEngagement(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return pageEngagement(await statsKey(site, range, filter));
}

async function pageEngagement(key: StatsKey): Promise<PageEngagement[]> {
  "use cache";
  cacheStats(key.siteId);

  const period = currentPeriod(key);
  return getDb().execute<PageEngagement>(
    sql`${sessionCtes(key.siteId, period)}
    select pathname,
      count(*)::int as views,
      count(engaged_ms)::int as measured,
      avg(engaged_ms)::float8 as "avgEngagedMs",
      count(*) filter (where scroll_depth >= 75)::int as "reached75"
    from t
    where occurred_at >= ${period.from} and ${attributionMatches(key.filter, "t")}
    group by pathname
    order by views desc, pathname
    limit 8`,
    "objects",
  );
}

// ---------------------------------------------------------------------------
// Source comparison: every channel and source side by side

export type SourceMetrics = SessionTotals & {
  // Sessions in the previous period of the same length.
  previousSessions: number;
  // CTA clicks (engagement) and successful form submissions (conversions)
  // credited to the source on ingestion, and the visitors who converted.
  clicks: number;
  conversions: number;
  converters: number;
};

export type ComparedSource = SourceMetrics & {
  channel: Channel | null;
  // Null for a channel total, and for direct and unknown traffic.
  source: string | null;
};

export type SourceComparison = {
  // One row per channel (null: unknown), largest first.
  channels: ComparedSource[];
  // One row per source within a channel, largest first.
  sources: ComparedSource[];
  total: SourceMetrics;
};

type GroupedRow = SessionTotals & {
  channel: Channel | null;
  source: string | null;
  // 0: grouped by channel and source; 1: by channel only; 3: grand total.
  level: number;
};

const EMPTY_TOTALS: SessionTotals = {
  sessions: 0,
  visitors: 0,
  pageviews: 0,
  measured: 0,
  engagedMs: 0,
  bounceBase: 0,
  bounces: 0,
};

async function groupedSessions(key: StatsKey, period: Period) {
  // Sessions grouped at three levels in one pass: per source, per channel and
  // overall (visitors can't be summed across groups, so each level counts
  // its own distinct visitors).
  return getDb().execute<GroupedRow>(
    sql`${sessionCtes(key.siteId, period)}
    select channel, source, grouping(channel, source)::int as level,
      count(*)::int as sessions,
      count(distinct visitor_id)::int as visitors,
      coalesce(sum(pageviews), 0)::int as pageviews,
      count(*) filter (where measured > 0)::int as measured,
      coalesce(sum(engaged_ms) filter (where measured > 0), 0)::float8 as "engagedMs",
      count(*) filter (where pageviews > 1 or measured > 0)::int as "bounceBase",
      count(*) filter (where pageviews = 1 and measured > 0 and engaged_ms < ${BOUNCE_UNDER_MS})::int as bounces
    from s
    where started_at >= ${period.from} and ${attributionMatches(key.filter, "s")}
    group by grouping sets ((channel, source), (channel), ())`,
    "objects",
  );
}

export async function getSourceComparison(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return sourceComparison(await statsKey(site, range, filter));
}

async function sourceComparison(key: StatsKey): Promise<SourceComparison> {
  "use cache";
  cacheStats(key.siteId);

  const current = currentPeriod(key);
  const previous = previousPeriod(key);
  const grouping = sql`grouping sets ((${events.channel}, ${events.source}), (${events.channel}), ())`;
  const [now, before, actions] = await Promise.all([
    groupedSessions(key, current),
    groupedSessions(key, previous),
    getDb()
      .select({
        channel: events.channel,
        source: events.source,
        level: sql<number>`grouping(${events.channel}, ${events.source})`.mapWith(Number),
        clicks: sql<number>`count(*) filter (where ${events.type} = 'cta_click')`.mapWith(Number),
        conversions: sql<number>`count(*) filter (where ${events.type} = 'form_submit')`.mapWith(Number),
        converters: sql<number>`count(distinct ${events.visitorId}) filter (where ${events.type} = 'form_submit')`.mapWith(Number),
      })
      .from(events)
      .where(
        and(
          eq(events.siteId, key.siteId),
          // Literal, for the partial index (see lib/dal/conversions.ts).
          sql`${events.type} in ('cta_click', 'form_submit')`,
          gte(events.occurredAt, current.from),
          current.to ? lt(events.occurredAt, current.to) : undefined,
          attributedTo(key.filter),
        ),
      )
      .groupBy(grouping),
  ]);

  const id = (row: { channel: Channel | null; source: string | null; level: number }) =>
    `${row.level}|${row.channel ?? ""}|${row.source ?? ""}`;
  const previousById = new Map(before.map((row) => [id(row), row.sessions]));
  const actionsById = new Map(actions.map((row) => [id(row), row]));
  const ids = new Set([...now.map(id), ...actions.map(id)]);
  const rows = [...ids].map((rowId) => {
    const [levelText, channel, source] = rowId.split("|");
    const sessions = now.find((row) => id(row) === rowId);
    const action = actionsById.get(rowId);
    return {
      ...EMPTY_TOTALS,
      ...(sessions && {
        sessions: sessions.sessions,
        visitors: sessions.visitors,
        pageviews: sessions.pageviews,
        measured: sessions.measured,
        engagedMs: sessions.engagedMs,
        bounceBase: sessions.bounceBase,
        bounces: sessions.bounces,
      }),
      level: Number(levelText),
      channel: (channel || null) as Channel | null,
      source: source || null,
      previousSessions: previousById.get(rowId) ?? 0,
      clicks: action?.clicks ?? 0,
      conversions: action?.conversions ?? 0,
      converters: action?.converters ?? 0,
    };
  });
  const bySize = (a: SourceMetrics, b: SourceMetrics) =>
    b.sessions - a.sessions || b.conversions - a.conversions || b.clicks - a.clicks;
  const strip = ({ level, ...row }: (typeof rows)[number]) => {
    void level;
    return row;
  };

  const total = rows.find((row) => row.level === 3);
  return {
    channels: rows.filter((row) => row.level === 1).sort(bySize).map(strip),
    sources: rows.filter((row) => row.level === 0).sort(bySize).map(strip),
    total: total
      ? strip(total)
      : { ...EMPTY_TOTALS, previousSessions: 0, clicks: 0, conversions: 0, converters: 0 },
  };
}

// ---------------------------------------------------------------------------
// Filter options: the channels and sources seen recently, for the picker

export type FilterOptions = {
  channels: (Channel | null)[];
  sources: { source: string; channel: Channel; sessions: number }[];
};

export async function getFilterOptions(site: OwnedSite, range: RangeKey) {
  return filterOptions(await statsKey(site, range));
}

async function filterOptions(key: StatsKey): Promise<FilterOptions> {
  "use cache";
  cacheStats(key.siteId);

  const period = currentPeriod(key);
  const rows = await getDb().execute<{
    channel: Channel | null;
    source: string | null;
    sessions: number;
  }>(
    sql`${sessionCtes(key.siteId, period)}
    select channel, source, count(*)::int as sessions
    from s where started_at >= ${period.from}
    group by channel, source
    order by sessions desc`,
    "objects",
  );
  const channels = [...new Set(rows.map((row) => row.channel))];
  const sources = rows
    .filter((row): row is { channel: Channel; source: string; sessions: number } =>
      Boolean(row.channel && row.source),
    )
    .slice(0, 30);
  return { channels, sources };
}
