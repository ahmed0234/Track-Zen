import "server-only";

import { and, countDistinct, desc, eq, gte, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";

import { events } from "@/db/schema";
import type {
  ConversionKind,
  ConversionType,
  ElementPlacement,
} from "@/lib/analytics/conversions";
import type { Channel } from "@/lib/analytics/attribution";
import type { TrafficFilter } from "@/lib/analytics/filter";
import { RANGES, type RangeKey } from "@/lib/analytics/ranges";
import {
  bucketKeys,
  cacheStats,
  labelsFor,
  rangeStart,
  statsKey,
  type StatsKey,
} from "@/lib/dal/analytics";
import type { OwnedSite } from "@/lib/dal/sites";
import { getDb } from "@/lib/db";

// Conversion and CTA analytics for one site. Same rules as
// lib/dal/analytics.ts: exported readers take an OwnedSite, and the
// 'use cache' readers they call are keyed on the site's data version, so the
// numbers are never stale. Recent events are live and uncached.
//
// Only successful form submissions are conversions. CTA clicks (Call now,
// Book now…) are engagement: reported next to conversions, never added to
// them, never in the conversion rate.
//
// Every query filters on `type in ('cta_click', 'form_submit')` as a literal,
// which lets Postgres use the partial index `events_site_action_time_idx`
// instead of scanning page views and engagement reports.

const isAction = (siteId: string) =>
  and(eq(events.siteId, siteId), sql`${events.type} in ('cta_click', 'form_submit')`);

// Clicks and submissions carry their own attribution (set on ingestion), so
// the traffic filter applies to their columns directly.
export function attributedTo(filter: TrafficFilter | null): SQL | undefined {
  if (!filter) return undefined;
  return and(
    filter.channel === "unknown"
      ? isNull(events.channel)
      : filter.channel
        ? eq(events.channel, filter.channel)
        : undefined,
    filter.source ? eq(events.source, filter.source) : undefined,
  );
}

function inRange({ siteId, range, timezone, filter }: StatsKey) {
  return and(
    isAction(siteId),
    gte(events.occurredAt, rangeStart(range, timezone)),
    attributedTo(filter),
  );
}

const clicks = () =>
  sql<number>`count(*) filter (where ${events.type} = 'cta_click')`.mapWith(Number);
const forms = () =>
  sql<number>`count(*) filter (where ${events.type} = 'form_submit')`.mapWith(Number);
// Distinct visitors with at least one (successful) form submission.
const converters = () =>
  sql<number>`count(distinct ${events.visitorId}) filter (where ${events.type} = 'form_submit')`.mapWith(Number);

// ---------------------------------------------------------------------------
// Overview: totals, change vs the previous period, and the time series.

export type ConversionTotals = {
  // CTA clicks (engagement, not conversions).
  clicks: number;
  // Successful form submissions: the conversions.
  forms: number;
  // Distinct visitors with at least one form submission. Visitor IDs rotate
  // daily (see lib/analytics/visitor.ts), so over several days this is
  // approximate, in the same way as the page-view visitor count it is
  // compared with.
  converters: number;
};

export type ConversionPoint = {
  key: string;
  label: string;
  fullLabel: string;
  clicks: number;
  forms: number;
};

export type ConversionOverview = {
  current: ConversionTotals;
  previous: ConversionTotals;
  series: ConversionPoint[];
};

export async function getConversionOverview(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return conversionOverview(await statsKey(site, range, filter));
}

async function conversionOverview(key: StatsKey): Promise<ConversionOverview> {
  "use cache";
  cacheStats(key.siteId);

  const { siteId, range, timezone, filter } = key;
  const db = getDb();
  const totals = {
    clicks: clicks(),
    forms: forms(),
    converters: converters(),
  };
  const format = RANGES[range].unit === "hour" ? 'YYYY-MM-DD"T"HH24' : "YYYY-MM-DD";
  const bucket = sql<string>`to_char(${events.occurredAt} at time zone ${timezone}, ${format})`;

  const [[current], [previous], rows] = await Promise.all([
    db.select(totals).from(events).where(inRange(key)),
    db
      .select(totals)
      .from(events)
      .where(
        and(
          isAction(siteId),
          gte(events.occurredAt, rangeStart(range, timezone, 2)),
          lt(events.occurredAt, rangeStart(range, timezone)),
          attributedTo(filter),
        ),
      ),
    db
      .select({ bucket, clicks: clicks(), forms: forms() })
      .from(events)
      .where(inRange(key))
      // By position (see the same query in analytics.ts).
      .groupBy(sql`1`),
  ]);

  const byBucket = new Map(rows.map((row) => [row.bucket, row]));
  const series = bucketKeys(range, timezone).map((bucketKey) => ({
    key: bucketKey,
    ...labelsFor(bucketKey),
    clicks: byBucket.get(bucketKey)?.clicks ?? 0,
    forms: byBucket.get(bucketKey)?.forms ?? 0,
  }));

  return { current, previous, series };
}

// ---------------------------------------------------------------------------
// Breakdowns

export type TopCta = {
  label: string;
  kind: ConversionKind;
  placements: ElementPlacement[];
  clicks: number;
};

export type TopForm = {
  label: string;
  kind: ConversionKind | null;
  pages: number;
  submissions: number;
};

export type SplitRow<T> = { value: T; clicks: number; forms: number };

export type ConversionBreakdowns = {
  ctas: TopCta[];
  forms: TopForm[];
  placements: SplitRow<ElementPlacement>[];
  kinds: SplitRow<ConversionKind>[];
  pages: SplitRow<string>[];
  // By the attributed traffic source. A null channel is unknown.
  sources: (SplitRow<string | null> & { channel: Channel | null })[];
  channels: SplitRow<Channel | null>[];
  campaigns: SplitRow<string>[];
};

export async function getConversionBreakdowns(
  site: OwnedSite,
  range: RangeKey,
  filter: TrafficFilter | null = null,
) {
  return conversionBreakdowns(await statsKey(site, range, filter));
}

async function conversionBreakdowns(key: StatsKey): Promise<ConversionBreakdowns> {
  "use cache";
  cacheStats(key.siteId);

  const db = getDb();
  const total = sql<number>`count(*)`.mapWith(Number);
  // Mixed lists rank conversions first; clicks only break ties.
  const ranked = [desc(forms()), desc(clicks())];

  const [ctas, topForms, placements, kinds, pages, sources, channels, campaigns] = await Promise.all([
    db
      .select({
        label: sql<string>`${events.elementLabel}`,
        kind: sql<ConversionKind>`coalesce(${events.conversionKind}, 'other')`,
        // Cast to text[]: the driver doesn't parse arrays of custom enums.
        placements: sql<ElementPlacement[] | null>`array_remove(array_agg(distinct ${events.elementPlacement}::text), null)`,
        clicks: total,
      })
      .from(events)
      .where(
        and(inRange(key), eq(events.type, "cta_click"), isNotNull(events.elementLabel)),
      )
      .groupBy(sql`1`, sql`2`)
      .orderBy(desc(total), sql`1`)
      .limit(8),
    db
      .select({
        label: sql<string>`${events.elementLabel}`,
        // A form name usually has one purpose; pick it deterministically.
        kind: sql<ConversionKind | null>`min(${events.conversionKind}::text)`,
        pages: countDistinct(events.pathname),
        submissions: total,
      })
      .from(events)
      .where(
        and(inRange(key), eq(events.type, "form_submit"), isNotNull(events.elementLabel)),
      )
      .groupBy(events.elementLabel)
      .orderBy(desc(total), events.elementLabel)
      .limit(8),
    db
      .select({
        value: sql<ElementPlacement>`coalesce(${events.elementPlacement}, 'main')`,
        clicks: clicks(),
        forms: forms(),
      })
      .from(events)
      .where(inRange(key))
      .groupBy(sql`1`),
    db
      .select({
        value: sql<ConversionKind>`${events.conversionKind}`,
        clicks: clicks(),
        forms: forms(),
      })
      .from(events)
      .where(and(inRange(key), isNotNull(events.conversionKind)))
      .groupBy(events.conversionKind)
      .orderBy(...ranked),
    db
      .select({
        value: events.pathname,
        clicks: clicks(),
        forms: forms(),
      })
      .from(events)
      .where(inRange(key))
      .groupBy(events.pathname)
      .orderBy(...ranked, events.pathname)
      .limit(8),
    db
      .select({
        value: events.source,
        channel: sql<Channel | null>`${events.channel}`,
        clicks: clicks(),
        forms: forms(),
      })
      .from(events)
      .where(inRange(key))
      .groupBy(events.source, events.channel)
      .orderBy(...ranked, events.source)
      .limit(8),
    db
      .select({ value: sql<Channel | null>`${events.channel}`, clicks: clicks(), forms: forms() })
      .from(events)
      .where(inRange(key))
      .groupBy(events.channel)
      .orderBy(...ranked, events.channel),
    db
      .select({ value: sql<string>`${events.utmCampaign}`, clicks: clicks(), forms: forms() })
      .from(events)
      .where(and(inRange(key), isNotNull(events.utmCampaign)))
      .groupBy(events.utmCampaign)
      .orderBy(...ranked, events.utmCampaign)
      .limit(8),
  ]);

  return {
    ctas: ctas.map((row) => ({ ...row, placements: row.placements ?? [] })),
    forms: topForms,
    placements,
    kinds,
    pages,
    sources,
    channels,
    campaigns,
  };
}

// ---------------------------------------------------------------------------
// Live data (uncached)

export type RecentConversion = {
  id: number;
  occurredAt: Date;
  type: ConversionType;
  label: string | null;
  kind: ConversionKind | null;
  placement: ElementPlacement | null;
  section: string | null;
  target: string | null;
  pathname: string;
  country: string | null;
  city: string | null;
  device: "desktop" | "mobile" | "tablet" | null;
  // Attributed on ingestion; a null channel is unknown.
  source: string | null;
  channel: Channel | null;
};

export async function getRecentConversions(
  site: OwnedSite,
  limit = 10,
): Promise<RecentConversion[]> {
  const rows = await getDb()
    .select({
      id: events.id,
      occurredAt: events.occurredAt,
      type: events.type,
      label: events.elementLabel,
      kind: events.conversionKind,
      placement: events.elementPlacement,
      section: events.elementSection,
      target: events.elementTarget,
      pathname: events.pathname,
      country: events.country,
      city: events.city,
      device: events.device,
      source: events.source,
      channel: events.channel,
    })
    .from(events)
    .where(isAction(site.id))
    .orderBy(desc(events.occurredAt))
    .limit(limit);
  return rows.map((row) => ({ ...row, type: row.type as ConversionType }));
}

// Whether any CTA click or form submission was recorded.
export async function hasActions(site: OwnedSite): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: events.id })
    .from(events)
    .where(isAction(site.id))
    .limit(1);
  return row !== undefined;
}
