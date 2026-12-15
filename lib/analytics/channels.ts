// Groups referrer hosts into traffic channels for the "Traffic sources" card.
// The order is the chart's fixed color order (chart-1 … chart-4).
export const CHANNELS = ["Direct", "Search", "Social", "Referral"] as const;

export type Channel = (typeof CHANNELS)[number];

const SEARCH =
  /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|brave|qwant|startpage|naver|seznam|kagi)\./;
const SOCIAL =
  /(^|\.)(facebook|fb|instagram|twitter|linkedin|lnkd|reddit|youtube|youtu|pinterest|tiktok|threads|bsky|mastodon|quora|ycombinator|discord|telegram|whatsapp|snapchat|tumblr)\./;
const SOCIAL_HOSTS = new Set(["t.co", "x.com", "t.me"]);

export function channelFor(referrerHost: string | null): Channel {
  if (!referrerHost) return "Direct";
  if (SEARCH.test(referrerHost)) return "Search";
  if (SOCIAL_HOSTS.has(referrerHost) || SOCIAL.test(referrerHost)) {
    return "Social";
  }
  return "Referral";
}
