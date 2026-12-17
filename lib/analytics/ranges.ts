// Date ranges the dashboard offers. "unit" is the chart bucket; "buckets" is
// how many of them make up the range (the current hour/day included).
// "days" is how far back the range reaches, which the plan limits
// (lib/plans.ts historyDays).
export const RANGES = {
  "24h": { label: "Last 24 hours", short: "24h", unit: "hour", buckets: 24, days: 1 },
  "7d": { label: "Last 7 days", short: "7 days", unit: "day", buckets: 7, days: 7 },
  "30d": { label: "Last 30 days", short: "30 days", unit: "day", buckets: 30, days: 30 },
  "90d": { label: "Last 90 days", short: "90 days", unit: "day", buckets: 90, days: 90 },
} as const;

export type RangeKey = keyof typeof RANGES;

export const DEFAULT_RANGE: RangeKey = "30d";

// The range in the URL, if the plan's history allows it (a longer one typed
// into the URL falls back to the default, which every plan allows).
export function parseRange(
  value: string | string[] | undefined,
  maxDays: number = Infinity,
): RangeKey {
  return typeof value === "string" &&
    Object.hasOwn(RANGES, value) &&
    RANGES[value as RangeKey].days <= maxDays
    ? (value as RangeKey)
    : DEFAULT_RANGE;
}
