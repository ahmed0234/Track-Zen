import type { Channel } from "@/lib/analytics/attribution";
import type { RangeKey } from "@/lib/analytics/ranges";

// The traffic filter's URL shape, without the attribution tables, so client
// components (range and source pickers) can build links cheaply. Parsing and
// labels are in lib/analytics/filter.ts.

// "unknown": visits whose source couldn't be determined (see attribution.ts).
export type ChannelFilter = Channel | "unknown";

export type TrafficFilter = {
  channel: ChannelFilter | null;
  // A platform key ("instagram"), an unknown referrer host or utm_source as
  // stored. Null: any source.
  source: string | null;
};

// The dashboard URL's query string for a range and filter, e.g.
// "?range=7d&channel=paid_search&source=google".
export function dashboardQuery(range: RangeKey, filter: TrafficFilter | null): string {
  const params = new URLSearchParams({ range });
  if (filter?.channel) params.set("channel", filter.channel);
  if (filter?.source) params.set("source", filter.source);
  return `?${params}`;
}

// Stable string for cache keys, React keys and picker values.
export function filterKey(filter: TrafficFilter | null): string {
  return filter ? `${filter.channel ?? "*"}|${filter.source ?? "*"}` : "all";
}
