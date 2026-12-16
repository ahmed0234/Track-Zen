// Example data for the landing page: one made-up local business website,
// used by every section so the numbers tell one consistent story. Only
// metrics the real dashboard reports appear here. Labelled "example data"
// wherever it is shown.

export const EXAMPLE_SITE = "yourbusiness.com";

// Deterministic daily series: a weekday rhythm, a trend and a little noise
// from an integer generator (identical on the server and in every browser).
const WEEK = [1.0, 1.07, 1.09, 1.06, 1.01, 0.86, 0.82];
function series(count: number, start: number, end: number, seed: number): number[] {
  let state = seed >>> 0;
  return Array.from({ length: count }, (_, i) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const noise = (state / 4294967296 - 0.5) * 0.12;
    const trend = start + ((end - start) * i) / Math.max(1, count - 1);
    return Math.round(trend * (WEEK[(i + seed) % 7] + noise));
  });
}
function pageViews(visitors: readonly number[], seed: number): number[] {
  let state = seed >>> 0;
  return visitors.map((value) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.round(value * (3.15 + (state / 4294967296) * 0.35));
  });
}

export type RangeKey = "7d" | "30d" | "90d";

export type Kpi = { label: string; value: string; change: string; up: boolean };

export type RangeData = {
  label: string;
  kpis: Kpi[];
  visitors: number[];
  pageViews: number[];
};

const visitors7 = series(7, 438, 470, 2);
const visitors30 = series(30, 352, 478, 5);
const visitors90 = series(90, 296, 470, 11);

export const RANGES: Record<RangeKey, RangeData> = {
  "7d": {
    label: "7 days",
    kpis: [
      { label: "Visitors", value: "3,180", change: "9%", up: true },
      { label: "Page views", value: "10,540", change: "12%", up: true },
      { label: "Avg. session duration", value: "2m 41s", change: "6%", up: true },
      { label: "Conversions", value: "79", change: "14%", up: true },
    ],
    visitors: visitors7,
    pageViews: pageViews(visitors7, 7),
  },
  "30d": {
    label: "30 days",
    kpis: [
      { label: "Visitors", value: "12,480", change: "18%", up: true },
      { label: "Page views", value: "41,300", change: "21%", up: true },
      { label: "Avg. session duration", value: "2m 48s", change: "8%", up: true },
      { label: "Conversions", value: "312", change: "24%", up: true },
    ],
    visitors: visitors30,
    pageViews: pageViews(visitors30, 13),
  },
  "90d": {
    label: "90 days",
    kpis: [
      { label: "Visitors", value: "33,950", change: "31%", up: true },
      { label: "Page views", value: "109,700", change: "35%", up: true },
      { label: "Avg. session duration", value: "2m 36s", change: "3%", up: false },
      { label: "Conversions", value: "846", change: "29%", up: true },
    ],
    visitors: visitors90,
    pageViews: pageViews(visitors90, 17),
  },
};

// "Today", "Yesterday", "12 days ago": timeless labels for example charts.
export function daysAgoLabel(index: number, count: number): string {
  const ago = count - 1 - index;
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return `${ago} days ago`;
}

// Chart slot per source, from the colorblind-validated order in globals.css.
// Only five slots are distinct, so the smaller sources get graded neutrals
// (n1 lightest to n4 faintest) rather than repeating a color.
export type Tone = "violet" | "aqua" | "blue" | "amber" | "pink" | "n1" | "n2" | "n3" | "n4";

export const TONE_FILL: Record<Tone, string> = {
  violet: "bg-chart-1",
  aqua: "bg-chart-2",
  blue: "bg-chart-3",
  amber: "bg-chart-4",
  pink: "bg-chart-5",
  n1: "bg-foreground/55",
  n2: "bg-foreground/38",
  n3: "bg-foreground/24",
  n4: "bg-foreground/14",
};
export const TONE_STROKE: Record<Tone, string> = {
  violet: "stroke-chart-1",
  aqua: "stroke-chart-2",
  blue: "stroke-chart-3",
  amber: "stroke-chart-4",
  pink: "stroke-chart-5",
  n1: "stroke-foreground/55",
  n2: "stroke-foreground/38",
  n3: "stroke-foreground/24",
  n4: "stroke-foreground/14",
};

export type Share = { name: string; share: number; visitors: string; tone: Tone };

// Last 30 days. Platforms are the specific sources TrackZen recognizes;
// channels group them.
export const PLATFORMS: Share[] = [
  { name: "Google Search", share: 31, visitors: "3,870", tone: "violet" },
  { name: "Google Ads", share: 18, visitors: "2,250", tone: "aqua" },
  { name: "Direct", share: 13, visitors: "1,620", tone: "blue" },
  { name: "Google Business Profile", share: 9, visitors: "1,120", tone: "amber" },
  { name: "Instagram", share: 7, visitors: "870", tone: "pink" },
  { name: "Yelp", share: 5, visitors: "620", tone: "n1" },
  { name: "Facebook", share: 4, visitors: "500", tone: "n2" },
  { name: "ChatGPT", share: 3, visitors: "370", tone: "n3" },
  { name: "Other", share: 10, visitors: "1,260", tone: "n4" },
];

export const CHANNELS: Share[] = [
  { name: "Organic search", share: 34, visitors: "4,240", tone: "violet" },
  { name: "Paid search", share: 18, visitors: "2,250", tone: "aqua" },
  { name: "Business listings", share: 14, visitors: "1,740", tone: "amber" },
  { name: "Direct", share: 13, visitors: "1,620", tone: "blue" },
  { name: "Organic social", share: 11, visitors: "1,370", tone: "pink" },
  { name: "Referral", share: 5, visitors: "620", tone: "n1" },
  { name: "AI assistants", share: 3, visitors: "370", tone: "n2" },
  { name: "Email", share: 2, visitors: "270", tone: "n3" },
];

export const TOP_PAGES = [
  { path: "/", views: "14,210", share: 100, time: "0:41", read: 38 },
  { path: "/services", views: "8,930", share: 63, time: "1:26", read: 57 },
  { path: "/pricing", views: "6,120", share: 43, time: "1:58", read: 64 },
  { path: "/book-online", views: "4,380", share: 31, time: "2:12", read: 71 },
  { path: "/blog/winter-checklist", views: "1,870", share: 13, time: "3:05", read: 69 },
  { path: "/about", views: "1,420", share: 10, time: "0:54", read: 46 },
];

// Share of measured page views that reached each scroll milestone.
export const SCROLL_DEPTH = [
  { depth: 25, share: 86 },
  { depth: 50, share: 68 },
  { depth: 75, share: 49 },
  { depth: 100, share: 31 },
];

export const COUNTRIES = [
  { code: "US", name: "United States", share: 71 },
  { code: "CA", name: "Canada", share: 9 },
  { code: "GB", name: "United Kingdom", share: 6 },
  { code: "AU", name: "Australia", share: 4 },
  { code: "DE", name: "Germany", share: 3 },
];

export const DEVICES = [
  { name: "Mobile", share: 64, tone: "violet" as Tone },
  { name: "Desktop", share: 31, tone: "aqua" as Tone },
  { name: "Tablet", share: 5, tone: "amber" as Tone },
];

export const BROWSERS = [
  { name: "Chrome", share: 58 },
  { name: "Safari", share: 29 },
  { name: "Edge", share: 7 },
  { name: "Firefox", share: 4 },
];

export const SYSTEMS = [
  { name: "iOS", share: 38 },
  { name: "Android", share: 27 },
  { name: "Windows", share: 22 },
  { name: "macOS", share: 11 },
];

// The Sources page: every source side by side (last 30 days).
export const SOURCE_TABLE = [
  { name: "Google Search", visitors: "3,870", duration: "3m 05s", bounce: "34%", conversions: 97, rate: "2.5%", best: false },
  { name: "Google Ads", visitors: "2,250", duration: "1m 52s", bounce: "49%", conversions: 63, rate: "2.8%", best: false },
  { name: "Direct", visitors: "1,620", duration: "3m 22s", bounce: "27%", conversions: 41, rate: "2.5%", best: false },
  { name: "Google Business Profile", visitors: "1,120", duration: "2m 31s", bounce: "29%", conversions: 58, rate: "5.2%", best: true },
  { name: "Instagram", visitors: "870", duration: "1m 18s", bounce: "58%", conversions: 9, rate: "1.0%", best: false },
  { name: "Yelp", visitors: "620", duration: "2m 44s", bounce: "31%", conversions: 34, rate: "5.5%", best: true },
];
