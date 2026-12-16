import "server-only";

import { sql, type SQL } from "drizzle-orm";

import type { TrafficFilter } from "@/lib/analytics/filter";

// Sessions, computed at query time from page views and their engagement
// reports. Nothing about sessions is stored: they're derived the same way on
// every read, so historical data is included and concurrent hits from one
// visitor (several tabs) can't split or duplicate a session.
//
// Definitions (documented in README.md, "Sessions and engagement"):
// - A visitor is the daily, cookie-free visitor hash (lib/analytics/visitor.ts),
//   so a session never spans UTC midnight.
// - A page view continues its visitor's session unless it starts more than
//   30 minutes after the visitor's previous activity ended. A page view's
//   activity ends at its start plus its engaged time, so reading one page for
//   40 minutes doesn't split the visit, and a tab left open doesn't extend it.
// - Duration: the engaged time of the session's page views, summed. Only
//   sessions with at least one engagement report have one ("measured").
// - Bounce: a measured single-page session engaged for under 10 seconds.
//   Single-page sessions without an engagement report (older scripts, a lost
//   report) are left out of the bounce rate instead of being guessed.
// - Attribution ("last non-direct touch", the rule conversions use too): the
//   session's first non-direct entry; else the visitor's latest non-direct
//   entry earlier that day; else a direct entry (this session's, else an
//   earlier one); else unknown (null channel). Entries are page views with a
//   channel (see db/schema.ts).
//
// The raw SQL lives here, in one place: window functions and CTEs read far
// better as SQL than through the query builder. Every reader passes its site
// ID and period as bind parameters.

export const SESSION_TIMEOUT_MINUTES = 30;
export const BOUNCE_UNDER_MS = 10_000;

// [from, to); to = null means up to now.
export type Period = { from: SQL; to: SQL | null };

// The CTE chain, ending in two relations:
//   s  one row per session: visitor_id, session_no, started_at, pageviews,
//      engaged_ms (null if unmeasured), measured (page views with an
//      engagement report), channel, source, utm_campaign, referrer_host
//   t  one row per page view: id, visitor_id, occurred_at, pathname,
//      engaged_ms, scroll_depth (null if unmeasured), and its session's
//      started_at, channel and source
// It reads from a day before the period: a visitor's earlier entries that day
// (for attribution) and a session already running when the period starts.
// Callers keep the rows that belong to the period: sessions by started_at,
// page views by occurred_at.
export function sessionCtes(siteId: string, { from, to }: Period): SQL {
  const scanFrom = sql`(${from}) - interval '1 day'`;
  return sql`
with
  tz_engagement as (
    select page_key, max(engaged_ms) as engaged_ms, max(scroll_depth) as scroll_depth
    from events
    where site_id = ${siteId} and type = 'engagement' and occurred_at >= ${scanFrom}
    group by page_key
  ),
  tz_pageviews as (
    select p.id, p.visitor_id, p.occurred_at, p.pathname, p.channel,
      e.engaged_ms, e.scroll_depth,
      p.occurred_at + make_interval(secs => coalesce(e.engaged_ms, 0) / 1000.0) as ended_at
    from events p
    left join tz_engagement e on e.page_key = p.page_key
    where p.site_id = ${siteId} and p.type = 'pageview' and p.occurred_at >= ${scanFrom}
      ${to ? sql`and p.occurred_at < ${to}` : sql``}
  ),
  tz_marked as (
    select tz_pageviews.*,
      case
        when occurred_at - max(ended_at) over (
          partition by visitor_id order by occurred_at, id
          rows between unbounded preceding and 1 preceding
        ) <= make_interval(mins => ${SESSION_TIMEOUT_MINUTES}) then 0
        else 1
      end as starts
    from tz_pageviews
  ),
  tz_numbered as (
    select tz_marked.*,
      sum(starts) over (
        partition by visitor_id order by occurred_at, id rows unbounded preceding
      ) as session_no
    from tz_marked
  ),
  tz_sessions as (
    select visitor_id, session_no,
      min(occurred_at) as started_at,
      count(*)::int as pageviews,
      sum(engaged_ms)::float8 as engaged_ms,
      count(engaged_ms)::int as measured,
      (array_agg(id order by occurred_at, id)
        filter (where channel is not null and channel <> 'direct'))[1] as non_direct_id,
      (array_agg(id order by occurred_at, id) filter (where channel = 'direct'))[1] as direct_id
    from tz_numbered
    group by visitor_id, session_no
  ),
  tz_grouped as (
    select tz_sessions.*,
      count(non_direct_id) over w as non_direct_group,
      count(direct_id) over w as direct_group
    from tz_sessions
    window w as (partition by visitor_id order by session_no rows unbounded preceding)
  ),
  tz_attributed as (
    select tz_grouped.*,
      coalesce(
        first_value(non_direct_id) over (partition by visitor_id, non_direct_group order by session_no),
        first_value(direct_id) over (partition by visitor_id, direct_group order by session_no)
      ) as entry_id
    from tz_grouped
  ),
  s as (
    select a.visitor_id, a.session_no, a.started_at, a.pageviews, a.engaged_ms, a.measured,
      x.channel, x.source, x.utm_campaign, x.referrer_host
    from tz_attributed a
    left join events x on x.id = a.entry_id
  ),
  t as (
    select n.id, n.visitor_id, n.occurred_at, n.pathname, n.engaged_ms, n.scroll_depth,
      s.started_at, s.channel, s.source
    from tz_numbered n
    join s on s.visitor_id = n.visitor_id and s.session_no = n.session_no
  )`;
}

// The filter as a predicate on `s` or `t` (both have channel and source).
export function attributionMatches(filter: TrafficFilter | null, alias: "s" | "t"): SQL {
  if (!filter) return sql`true`;
  const column = (name: string) => sql.raw(`${alias}.${name}`);
  const parts: SQL[] = [];
  if (filter.channel === "unknown") parts.push(sql`${column("channel")} is null`);
  else if (filter.channel) parts.push(sql`${column("channel")} = ${filter.channel}`);
  if (filter.source) parts.push(sql`${column("source")} = ${filter.source}`);
  return parts.length ? sql.join(parts, sql` and `) : sql`true`;
}

// IDs of the period's page views whose session matches the filter, as a
// subquery for `events.id in (…)`.
export function filteredPageviewIds(
  siteId: string,
  period: Period,
  filter: TrafficFilter,
): SQL {
  return sql`(${sessionCtes(siteId, period)}
    select t.id from t
    where t.occurred_at >= ${period.from} and ${attributionMatches(filter, "t")})`;
}
