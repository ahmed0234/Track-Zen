import "server-only";

import { cache } from "react";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  sql,
  type SQL,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { cacheLife, cacheTag, io } from "next/cache";

import { events } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import type { Channel } from "@/lib/analytics/attribution";
import type { TrafficFilter } from "@/lib/analytics/filter";
import { RANGES, type RangeKey } from "@/lib/analytics/ranges";
import {
  attributionMatches,
  filteredPageviewIds,
  sessionCtes,
  type Period,
} from "@/lib/dal/sessions";
import type { OwnedSite } from "@/lib/dal/sites";
import { getDb } from "@/lib/db";

// Page-view analytics for one site. Every exported reader takes an OwnedSite
// (see lib/dal/sites.ts), so ownership is checked before any query runs.
// Conversion and engagement reports (lib/dal/conversions.ts, engagement.ts)
// share the cache keys, time buckets and traffic filter defined here.
//
// Traffic filter: with a filter (a channel and/or source, see
// lib/analytics/filter.ts), page-view reports keep only page views whose
// session is attributed to it (lib/dal/sessions.ts). Later page views of a
// visit have no attribution of their own, so they're matched through their
// session.
//
// Caching: aggregates are cached with a *data version* in the cache key: the
// time of the site's latest event plus the current time bucket. A new page
// view, or the range moving on to a new hour/day, changes the key, so cached
// numbers are never stale; while nothing changes, reloads, range switches and
// other tabs reuse them instead of rescanning events. Reading the version is
// one index lookup. Live counters are not cached.

export type StatsKey = {
  siteId: string;
  timezone: string;
  range: RangeKey;
  filter: TrafficFilter | null;
  // Only part of the cache key (see above); not read by the queries.
  version: string;
};

export function cacheStats(siteId: string) {
  cacheTag(cacheTags.stats(siteId));
  cacheLife("hours");
}

// Time of the site's latest event of any kind (0 if none). Deduplicated per
// request.
const latestEventAt = cache(async (siteId: string): Promise<number> => {
  const [row] = await getDb()
    .select({ occurredAt: events.occurredAt })
    .from(events)
    .where(eq(events.siteId, siteId))
    .orderBy(desc(events.occurredAt))
    .limit(1);
  return row?.occurredAt.getTime() ?? 0;
});

// The current time, read per request. Cache keys depend on it, so it must not
// be captured into a prerender or a partial prefetch, where it would go stale.
// `io()` keeps everything after it out of prerendering (the section's Suspense
// fallback is shown instead) and resolves immediately on a real request.
async function requestTime(): Promise<number> {
  await io();
  return Date.now();
}

export async function statsKey(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
): Promise<StatsKey> {
  const { date, hour } = zonedParts(await requestTime(), site.timezone);
  const window = RANGES[range].unit === "hour" ? `${date}T${hour}` : date;
  return {
    siteId: site.id,
    timezone: site.timezone,
    range,
    // Normalized, so equal filters share a cache entry.
    filter: filter ? { channel: filter.channel, source: filter.source } : null,
    version: `${await latestEventAt(site.id)}@${window}`,
  };
}

const isPageview = (siteId: string) =>
  and(eq(events.siteId, siteId), eq(events.type, "pageview"));

// Start of the range and of the period before it, as SQL. Ranges start on a
// bucket boundary (hour or day) in the site's time zone, so the first bucket
// is complete.
export function rangeStart(
  range: RangeKey,
  timezone: string,
  periodsBack = 1,
): SQL {
  const { unit, buckets } = RANGES[range];
  const back = buckets * periodsBack - 1;
  return unit === "hour"
    ? sql`(date_trunc('hour', now() at time zone ${timezone}) - make_interval(hours => ${back}::int)) at time zone ${timezone}`
    : sql`(date_trunc('day', now() at time zone ${timezone}) - make_interval(days => ${back}::int)) at time zone ${timezone}`;
}

// The range, and the period of the same length before it.
export function currentPeriod({ range, timezone }: StatsKey): Period {
  return { from: rangeStart(range, timezone), to: null };
}

export function previousPeriod({ range, timezone }: StatsKey): Period {
  return { from: rangeStart(range, timezone, 2), to: rangeStart(range, timezone) };
}

// Page views in a period, restricted to the key's traffic filter.
function pageviewsIn(key: StatsKey, period: Period) {
  return and(
    isPageview(key.siteId),
    gte(events.occurredAt, period.from),
    period.to ? lt(events.occurredAt, period.to) : undefined,
    key.filter
      ? sql`${events.id} in ${filteredPageviewIds(key.siteId, period, key.filter)}`
      : undefined,
  );
}

function inRange(key: StatsKey) {
  return pageviewsIn(key, currentPeriod(key));
}

// ---------------------------------------------------------------------------
// Buckets

export type SeriesPoint = {
  key: string;
  label: string;
  fullLabel: string;
  pageviews: number;
  visitors: number;
};

function zonedParts(timestamp: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(timestamp);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: get("hour") };
}

// Keys matching the SQL bucket format below, oldest first, gaps included.
export function bucketKeys(range: RangeKey, timezone: string): string[] {
  const { unit, buckets } = RANGES[range];
  const now = Date.now();

  if (unit === "day") {
    const today = Date.parse(`${zonedParts(now, timezone).date}T00:00:00Z`);
    return Array.from({ length: buckets }, (_, index) =>
      new Date(today - (buckets - 1 - index) * 86_400_000)
        .toISOString()
        .slice(0, 10),
    );
  }

  const keys = new Set<string>();
  for (let index = buckets - 1; index >= 0; index--) {
    const { date, hour } = zonedParts(now - index * 3_600_000, timezone);
    keys.add(`${date}T${hour}`);
  }
  return [...keys];
}

const dayLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const dayFullLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function labelsFor(key: string) {
  const [date, hour] = key.split("T");
  const day = new Date(`${date}T00:00:00Z`);
  if (hour === undefined) {
    return { label: dayLabel.format(day), fullLabel: dayFullLabel.format(day) };
  }
  return {
    label: `${hour}:00`,
    fullLabel: `${dayLabel.format(day)}, ${hour}:00`,
  };
}

// ---------------------------------------------------------------------------
// Overview: totals, change vs the previous period, and the time series.

export type Totals = { pageviews: number; visitors: number };

export type Overview = {
  current: Totals;
  previous: Totals;
  series: SeriesPoint[];
};

export async function getOverview(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return overview(await statsKey(site, range, filter));
}

async function overview(key: StatsKey): Promise<Overview> {
  "use cache";
  cacheStats(key.siteId);

  const { range, timezone } = key;
  const db = getDb();
  const totals = {
    pageviews: count(),
    visitors: countDistinct(events.visitorId),
  };
  const format = RANGES[range].unit === "hour" ? 'YYYY-MM-DD"T"HH24' : "YYYY-MM-DD";
  const bucket = sql<string>`to_char(${events.occurredAt} at time zone ${timezone}, ${format})`;

  const [[current], [previous], rows] = await Promise.all([
    db.select(totals).from(events).where(inRange(key)),
    db.select(totals).from(events).where(pageviewsIn(key, previousPeriod(key))),
    db
      .select({ bucket, ...totals })
      .from(events)
      .where(inRange(key))
      // By position: the bucket expression carries bind parameters, and
      // Postgres won't match a repeated parameterized expression.
      .groupBy(sql`1`),
  ]);

  const byBucket = new Map(rows.map((row) => [row.bucket, row]));
  const series = bucketKeys(range, timezone).map((bucketKey) => ({
    key: bucketKey,
    ...labelsFor(bucketKey),
    pageviews: byBucket.get(bucketKey)?.pageviews ?? 0,
    visitors: byBucket.get(bucketKey)?.visitors ?? 0,
  }));

  return { current, previous, series };
}

// ---------------------------------------------------------------------------
// Ranked lists

export type RankedRow = { value: string; count: number };

async function topBy(
  key: StatsKey,
  column: AnyPgColumn,
  metric: "pageviews" | "visitors",
  limit: number,
): Promise<RankedRow[]> {
  const value =
    metric === "pageviews" ? count() : countDistinct(events.visitorId);
  return getDb()
    .select({ value: sql<string>`${column}`, count: value })
    .from(events)
    .where(and(inRange(key), isNotNull(column)))
    .groupBy(column)
    .orderBy(desc(value), column)
    .limit(limit);
}

export async function getTopPages(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return topPages(await statsKey(site, range, filter));
}

async function topPages(key: StatsKey) {
  "use cache";
  cacheStats(key.siteId);
  return topBy(key, events.pathname, "pageviews", 8);
}

// Traffic sources, by the attribution of each visit (session, see
// lib/dal/sessions.ts), for sessions that started in the range. A visitor
// with sessions from two sources counts once under each; sessions are never
// counted twice.
export type SourceRow = {
  source: string | null;
  // Null: unknown.
  channel: Channel | null;
  visitors: number;
  sessions: number;
};

export type SourceCount = { value: string; visitors: number; sessions: number };

export type Sources = {
  channels: { channel: Channel | null; visitors: number; sessions: number }[];
  sources: SourceRow[];
  campaigns: SourceCount[];
  referrers: SourceCount[];
};

export async function getSources(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return sources(await statsKey(site, range, filter));
}

async function sources(key: StatsKey): Promise<Sources> {
  "use cache";
  cacheStats(key.siteId);

  const period = currentPeriod(key);
  // One statement, so the sessions are computed once for all four lists.
  // `columns` are trusted literals from this function, never input.
  const list = (columns: string, limit: number | null, column = columns) =>
    sql.raw(`(select coalesce(json_agg(r), '[]') from (
      select ${columns}, count(distinct visitor_id)::int as visitors, count(*)::int as sessions
      from matched ${column === columns ? "" : `where ${column} is not null`}
      group by ${column}
      order by visitors desc, sessions desc, ${column}
      ${limit ? `limit ${limit}` : ""}
    ) r)`);
  const [row] = await getDb().execute<Sources>(
    sql`${sessionCtes(key.siteId, period)},
    matched as (
      select * from s
      where started_at >= ${period.from} and ${attributionMatches(key.filter, "s")}
    )
    select
      ${list("channel", null)} as channels,
      ${list("source, channel", 8)} as sources,
      ${list("utm_campaign as value", 8, "utm_campaign")} as campaigns,
      ${list("referrer_host as value", 8, "referrer_host")} as referrers`,
    "objects",
  );
  return row;
}

export type Breakdowns = Record<
  "countries" | "devices" | "browsers" | "systems",
  RankedRow[]
>;

export async function getBreakdowns(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return breakdowns(await statsKey(site, range, filter));
}

async function breakdowns(key: StatsKey): Promise<Breakdowns> {
  "use cache";
  cacheStats(key.siteId);

  const [countries, devices, browsers, systems] = await Promise.all([
    topBy(key, events.country, "visitors", 8),
    topBy(key, events.device, "visitors", 3),
    topBy(key, events.browser, "visitors", 8),
    topBy(key, events.os, "visitors", 8),
  ]);
  return { countries, devices, browsers, systems };
}

// ---------------------------------------------------------------------------
// Live data (uncached)

export async function getLiveVisitors(site: OwnedSite): Promise<number> {
  const [row] = await getDb()
    .select({ visitors: countDistinct(events.visitorId) })
    .from(events)
    .where(
      and(
        isPageview(site.id),
        gte(events.occurredAt, sql`now() - interval '5 minutes'`),
      ),
    );
  return row.visitors;
}

export type RecentPageview = {
  id: number;
  occurredAt: Date;
  pathname: string;
  country: string | null;
  city: string | null;
  device: "desktop" | "mobile" | "tablet" | null;
  browser: string | null;
  // The visit's attribution: its entry's, or for a later page view, the
  // visitor's latest entry up to then (non-direct first). Null if unknown.
  source: string | null;
  channel: Channel | null;
};

export async function getRecentPageviews(
  site: OwnedSite,
  limit = 8,
): Promise<RecentPageview[]> {
  return getDb()
    .select({
      id: events.id,
      occurredAt: events.occurredAt,
      pathname: events.pathname,
      country: events.country,
      city: events.city,
      device: events.device,
      browser: events.browser,
      attribution: sql<{ source: string | null; channel: Channel } | null>`(
        select json_build_object('source', x.source, 'channel', x.channel)
        from events x
        where x.site_id = events.site_id
          and x.visitor_id = events.visitor_id
          and x.type = 'pageview' and x.channel is not null
          and x.occurred_at <= events.occurred_at
        order by x.channel = 'direct', x.occurred_at desc
        limit 1
      )`,
    })
    .from(events)
    .where(isPageview(site.id))
    .orderBy(desc(events.occurredAt))
    .limit(limit)
    .then((rows) =>
      rows.map(({ attribution, ...row }) => ({
        ...row,
        source: attribution?.source ?? null,
        channel: attribution?.channel ?? null,
      })),
    );
}

// Whether the site has recorded anything yet (page views or conversions).
export async function hasEvents(site: OwnedSite): Promise<boolean> {
  return (await latestEventAt(site.id)) > 0;
}

// ---------------------------------------------------------------------------
// Activity across the user's sites (for the "Your websites" card)

export type SiteActivity = { total: number; daily: number[] };

export async function getSitesActivity(
  sites: OwnedSite[],
): Promise<Record<string, SiteActivity>> {
  const today = new Date(await requestTime()).toISOString().slice(0, 10);
  const versions = await Promise.all(
    sites.map(async (site) => `${site.id}:${await latestEventAt(site.id)}`),
  );
  return sitesActivity(
    sites.map((site) => site.id),
    `${versions.join(",")}@${today}`,
  );
}

async function sitesActivity(
  siteIds: string[],
  // Only part of the cache key (see the top of this file).
  version: string,
): Promise<Record<string, SiteActivity>> {
  "use cache";
  siteIds.forEach(cacheStats);
  void version;

  const days = 7;
  const result: Record<string, SiteActivity> = {};
  for (const id of siteIds) {
    result[id] = { total: 0, daily: Array<number>(days).fill(0) };
  }
  if (siteIds.length === 0) return result;

  // UTC days: one shared axis for sites in different time zones.
  const utcToday = sql`(now() at time zone 'UTC')::date`;
  const rows = await getDb()
    .select({
      siteId: events.siteId,
      daysAgo: sql<number>`(${utcToday} - (${events.occurredAt} at time zone 'UTC')::date)::int`,
      pageviews: count(),
    })
    .from(events)
    .where(
      and(
        inArray(events.siteId, siteIds),
        eq(events.type, "pageview"),
        gte(
          events.occurredAt,
          sql`(${utcToday} - ${days - 1}::int)::timestamp at time zone 'UTC'`,
        ),
      ),
    )
    .groupBy(events.siteId, sql`2`);

  for (const row of rows) {
    const activity = result[row.siteId];
    const index = days - 1 - row.daysAgo;
    if (!activity || index < 0 || index >= days) continue;
    activity.daily[index] += row.pageviews;
    activity.total += row.pageviews;
  }
  return result;
}
