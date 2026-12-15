// Date ranges the dashboard offers. "unit" is the chart bucket; "buckets" is
// how many of them make up the range (the current hour/day included).
export const RANGES = {
  "24h": { label: "Last 24 hours", short: "24h", unit: "hour", buckets: 24 },
  "7d": { label: "Last 7 days", short: "7 days", unit: "day", buckets: 7 },
  "30d": { label: "Last 30 days", short: "30 days", unit: "day", buckets: 30 },
  "90d": { label: "Last 90 days", short: "90 days", unit: "day", buckets: 90 },
} as const;

export type RangeKey = keyof typeof RANGES;

export const DEFAULT_RANGE: RangeKey = "30d";

export function parseRange(value: string | string[] | undefined): RangeKey {
  return typeof value === "string" && value in RANGES
    ? (value as RangeKey)
    : DEFAULT_RANGE;
}
