const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const whole = new Intl.NumberFormat("en-US");

// 1234 → "1.2K". Values under 10,000 keep every digit ("9,876").
export function formatCount(value: number): string {
  return value < 10_000 ? whole.format(value) : compact.format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits).replace(/\.0+$/, "")}%`;
}

// Relative change from `previous` to `current`, or null when there's no
// baseline to compare with.
export function relativeChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return (current - previous) / previous;
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

export function countryName(code: string): string {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}
