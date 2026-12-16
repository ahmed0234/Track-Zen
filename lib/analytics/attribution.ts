// Traffic attribution: which platform and channel a visit came from.
//
// Evidence, most reliable first:
// 1. UTM parameters (utm_source, utm_medium…): set on purpose by the website
//    owner, so they win. The tracking links on the Settings page create them.
// 2. Ad click IDs added by ad platforms (gclid, msclkid, ttclid…): a paid
//    click on that platform. fbclid is the exception: Meta adds it to every
//    outbound link, ads or not, so it only says "Facebook or Instagram".
// 3. The referrer's host (google.com, l.instagram.com, yelp.com…).
// Nothing at all is a direct visit. Many apps (Instagram, TikTok, email apps)
// open links without a referrer, so their visits look direct unless the link
// is tagged: the classifier never guesses a platform it has no evidence for.
//
// Used on ingestion (app/api/collect) and by scripts/backfill-attribution.ts.
// Keep it free of server-only imports.

import { stripWww } from "@/lib/domain";

export const CHANNELS = [
  "direct",
  "organic_search",
  "paid_search",
  "organic_social",
  "paid_social",
  "email",
  "local",
  "ai",
  "referral",
  "campaign",
] as const;

export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_LABELS: Record<Channel, string> = {
  direct: "Direct",
  organic_search: "Organic search",
  paid_search: "Paid search",
  organic_social: "Organic social",
  paid_social: "Paid social",
  email: "Email",
  local: "Business listings",
  ai: "AI assistants",
  referral: "Referral",
  campaign: "Other campaigns",
};

type Kind = "search" | "social" | "local" | "ai" | "email";

type Platform = {
  name: string;
  kind: Kind;
  // Name for paid traffic, when the platform sells ads.
  ads?: string;
};

export const PLATFORMS = {
  // Search engines
  google: { name: "Google Search", kind: "search", ads: "Google Ads" },
  bing: { name: "Bing", kind: "search", ads: "Microsoft Ads" },
  duckduckgo: { name: "DuckDuckGo", kind: "search" },
  yahoo: { name: "Yahoo", kind: "search" },
  baidu: { name: "Baidu", kind: "search" },
  yandex: { name: "Yandex", kind: "search" },
  ecosia: { name: "Ecosia", kind: "search" },
  brave: { name: "Brave Search", kind: "search" },
  qwant: { name: "Qwant", kind: "search" },
  startpage: { name: "Startpage", kind: "search" },
  naver: { name: "Naver", kind: "search" },
  seznam: { name: "Seznam", kind: "search" },
  kagi: { name: "Kagi", kind: "search" },
  // Social networks
  facebook: { name: "Facebook", kind: "social", ads: "Facebook Ads" },
  instagram: { name: "Instagram", kind: "social", ads: "Instagram Ads" },
  // fbclid without a referrer: Meta doesn't say which of its apps it was.
  meta: { name: "Facebook or Instagram", kind: "social", ads: "Meta Ads" },
  x: { name: "X (Twitter)", kind: "social", ads: "X Ads" },
  linkedin: { name: "LinkedIn", kind: "social", ads: "LinkedIn Ads" },
  tiktok: { name: "TikTok", kind: "social", ads: "TikTok Ads" },
  youtube: { name: "YouTube", kind: "social", ads: "YouTube Ads" },
  pinterest: { name: "Pinterest", kind: "social", ads: "Pinterest Ads" },
  reddit: { name: "Reddit", kind: "social", ads: "Reddit Ads" },
  snapchat: { name: "Snapchat", kind: "social", ads: "Snapchat Ads" },
  threads: { name: "Threads", kind: "social" },
  bluesky: { name: "Bluesky", kind: "social" },
  whatsapp: { name: "WhatsApp", kind: "social" },
  telegram: { name: "Telegram", kind: "social" },
  discord: { name: "Discord", kind: "social" },
  quora: { name: "Quora", kind: "social" },
  tumblr: { name: "Tumblr", kind: "social" },
  hackernews: { name: "Hacker News", kind: "social" },
  // Business listings and directories
  google_business: { name: "Google Business Profile", kind: "local" },
  yelp: { name: "Yelp", kind: "local", ads: "Yelp Ads" },
  apple_maps: { name: "Apple Maps", kind: "local" },
  bing_places: { name: "Bing Places", kind: "local" },
  nextdoor: { name: "Nextdoor", kind: "local", ads: "Nextdoor Ads" },
  tripadvisor: { name: "Tripadvisor", kind: "local" },
  angi: { name: "Angi", kind: "local" },
  houzz: { name: "Houzz", kind: "local" },
  thumbtack: { name: "Thumbtack", kind: "local" },
  homeadvisor: { name: "HomeAdvisor", kind: "local" },
  bbb: { name: "Better Business Bureau", kind: "local" },
  yellowpages: { name: "Yellow Pages", kind: "local" },
  foursquare: { name: "Foursquare", kind: "local" },
  // AI assistants
  chatgpt: { name: "ChatGPT", kind: "ai" },
  perplexity: { name: "Perplexity", kind: "ai" },
  claude: { name: "Claude", kind: "ai" },
  gemini: { name: "Gemini", kind: "ai" },
  copilot: { name: "Microsoft Copilot", kind: "ai" },
  deepseek: { name: "DeepSeek", kind: "ai" },
  // Webmail
  gmail: { name: "Gmail", kind: "email" },
  outlook: { name: "Outlook", kind: "email" },
  yahoo_mail: { name: "Yahoo Mail", kind: "email" },
  proton_mail: { name: "Proton Mail", kind: "email" },
} satisfies Record<string, Platform>;

export type PlatformKey = keyof typeof PLATFORMS;

const isPlatform = (key: string): key is PlatformKey => Object.hasOwn(PLATFORMS, key);

// Referrer hosts (without www.), most specific first. Android apps send
// "android-app://<package>/", whose host is the package name.
const HOSTS: [RegExp, PlatformKey][] = [
  [/^gemini\.google\.com$|^bard\.google\.com$/, "gemini"],
  [/^mail\.google\.com$|^com\.google\.android\.gm$/, "gmail"],
  [/^(maps|business)\.google(\.[a-z]{2,3}){1,2}$|^com\.google\.android\.apps\.maps$/, "google_business"],
  [/^((m|news)\.)?google(\.[a-z]{2,3}){1,2}$|^com\.google\.android\.(googlequicksearchbox|gm\.lite)$/, "google"],
  [/^(cn\.)?bing\.com$/, "bing"],
  [/^duckduckgo\.com$/, "duckduckgo"],
  [/^mail\.yahoo\.com$/, "yahoo_mail"],
  [/^([a-z]{2}\.)?(search\.)?yahoo\.(com|co\.[a-z]{2}|[a-z]{2})$/, "yahoo"],
  [/^(m\.)?baidu\.com$/, "baidu"],
  [/^yandex\.(ru|com|by|kz|com\.tr)$|^ya\.ru$/, "yandex"],
  [/^ecosia\.org$/, "ecosia"],
  [/^search\.brave\.com$/, "brave"],
  [/^qwant\.com$/, "qwant"],
  [/^startpage\.com$/, "startpage"],
  [/^(m\.)?search\.naver\.com$|^naver\.com$/, "naver"],
  [/^(search\.)?seznam\.cz$/, "seznam"],
  [/^kagi\.com$/, "kagi"],
  [/^((l|lm|m|mbasic|web|business)\.)?facebook\.com$|^fb\.(com|me)$|^com\.facebook\.(katana|lite)$/, "facebook"],
  [/^(l\.)?instagram\.com$|^com\.instagram\.android$/, "instagram"],
  [/^t\.co$|^(mobile\.)?(twitter|x)\.com$|^com\.twitter\.android$/, "x"],
  [/^([a-z]{2}\.)?linkedin\.com$|^lnkd\.in$|^com\.linkedin\.android$/, "linkedin"],
  [/^((m|vm|vt)\.)?tiktok\.com$|^com\.zhiliaoapp\.musically$|^com\.ss\.android\.ugc\.trill$/, "tiktok"],
  [/^((m|music)\.)?youtube\.com$|^youtu\.be$|^com\.google\.android\.youtube$/, "youtube"],
  [/^([a-z]{2}\.)?pinterest(\.[a-z]{2,3}){1,2}$|^pin\.it$/, "pinterest"],
  [/^((old|new|out|np)\.)?reddit\.com$|^com\.reddit\.frontpage$/, "reddit"],
  [/^snapchat\.com$/, "snapchat"],
  [/^threads\.(net|com)$/, "threads"],
  [/^bsky\.app$/, "bluesky"],
  [/^(web\.|api\.)?whatsapp\.com$|^wa\.me$/, "whatsapp"],
  [/^t\.me$|^web\.telegram\.org$/, "telegram"],
  [/^discord(app)?\.com$/, "discord"],
  [/^quora\.com$/, "quora"],
  [/^tumblr\.com$/, "tumblr"],
  [/^news\.ycombinator\.com$/, "hackernews"],
  [/^((m|biz)\.)?yelp(\.[a-z]{2,3}){1,2}$|^com\.yelp\.android$/, "yelp"],
  [/^maps\.apple\.com$/, "apple_maps"],
  [/^bingplaces\.com$/, "bing_places"],
  [/^nextdoor\.(com|co\.uk)$/, "nextdoor"],
  [/^tripadvisor(\.[a-z]{2,3}){1,2}$/, "tripadvisor"],
  [/^angi(eslist)?\.com$/, "angi"],
  [/^houzz(\.[a-z]{2,3}){1,2}$/, "houzz"],
  [/^thumbtack\.com$/, "thumbtack"],
  [/^homeadvisor\.com$/, "homeadvisor"],
  [/^bbb\.org$/, "bbb"],
  [/^yellowpages\.(com|ca)$/, "yellowpages"],
  [/^foursquare\.com$/, "foursquare"],
  [/^chatgpt\.com$|^chat\.openai\.com$/, "chatgpt"],
  [/^perplexity\.ai$/, "perplexity"],
  [/^claude\.ai$/, "claude"],
  [/^copilot\.microsoft\.com$/, "copilot"],
  [/^chat\.deepseek\.com$/, "deepseek"],
  [/^outlook\.(live|office|office365)\.com$/, "outlook"],
  [/^mail\.proton\.me$/, "proton_mail"],
];

function platformOfHost(host: string): PlatformKey | null {
  for (const [pattern, key] of HOSTS) if (pattern.test(host)) return key;
  return null;
}

// utm_source values for known platforms. Matched after lowercasing and
// turning spaces and hyphens into underscores.
const SOURCE_ALIASES: Record<string, PlatformKey> = {
  google_business_profile: "google_business",
  google_business: "google_business",
  google_my_business: "google_business",
  googlemybusiness: "google_business",
  gbp: "google_business",
  gmb: "google_business",
  google_maps: "google_business",
  adwords: "google",
  google_ads: "google",
  googleads: "google",
  microsoft: "bing",
  microsoft_ads: "bing",
  fb: "facebook",
  ig: "instagram",
  insta: "instagram",
  twitter: "x",
  tw: "x",
  lnkd: "linkedin",
  li: "linkedin",
  tt: "tiktok",
  yt: "youtube",
  chat_gpt: "chatgpt",
  openai: "chatgpt",
};

function platformOfSource(source: string): PlatformKey | null {
  const key = source.replace(/[\s-]+/g, "_");
  if (Object.hasOwn(SOURCE_ALIASES, key)) return SOURCE_ALIASES[key];
  if (isPlatform(key)) return key;
  // utm_source=instagram.com, utm_source=l.facebook.com
  return /\./.test(key) ? platformOfHost(stripWww(key)) : null;
}

const PAID_MEDIUM = /^(cpc|ppc|cpm|cpv|cpa|paid|paid_?(search|social|media|ads?)|sem|ads?|sponsored|display|retargeting|remarketing)$/;
const SOCIAL_MEDIUM = /^(social|social_?(media|network|organic)|organic_?social|sm|bio|link_?in_?bio|post|story|stories|reel|reels|video|profile)$/;
const EMAIL_MEDIUM = /^(e_?mail|newsletter|mail)$/;
const LOCAL_MEDIUM = /^(local|listing|directory|gbp|gmb|business_?profile|maps)$/;
const REFERRAL_MEDIUM = /^(referral|ref|partner|affiliate)$/;
const GBP_HINT = /(^|_)(gbp|gmb)(_|$)|business_?profile|my_?business/;

// The channel a platform's traffic belongs to when nothing says it's paid.
function organicChannel(kind: Kind | null): Channel {
  switch (kind) {
    case "search":
      return "organic_search";
    case "social":
      return "organic_social";
    case "local":
      return "local";
    case "ai":
      return "ai";
    case "email":
      return "email";
    default:
      return "referral";
  }
}

function channelFromUtm(medium: string | null, kind: Kind | null): Channel {
  const m = medium?.replace(/[\s-]+/g, "_") ?? "";
  if (PAID_MEDIUM.test(m) || /(^|_)paid(_|$)/.test(m)) {
    if (/social/.test(m) || kind === "social") return "paid_social";
    if (kind === "search") return "paid_search";
    // Paid traffic from a listing (a Yelp ad) is still that listing.
    if (kind === "local") return "local";
    return "campaign";
  }
  if (SOCIAL_MEDIUM.test(m)) return "organic_social";
  if (EMAIL_MEDIUM.test(m)) return "email";
  if (LOCAL_MEDIUM.test(m)) return "local";
  if (REFERRAL_MEDIUM.test(m)) return "referral";
  if (m === "organic") return kind === "search" || kind === null ? "organic_search" : organicChannel(kind);
  // No medium, or one we don't know: go by the platform; an unknown
  // platform is just a tagged campaign.
  return kind ? organicChannel(kind) : "campaign";
}

// Ad click IDs, in priority order. Values are never stored.
const PAID_CLICK_IDS: [string, PlatformKey, Channel][] = [
  ["gclid", "google", "paid_search"],
  ["gbraid", "google", "paid_search"],
  ["wbraid", "google", "paid_search"],
  ["dclid", "google", "paid_search"],
  ["msclkid", "bing", "paid_search"],
  ["ttclid", "tiktok", "paid_social"],
  ["li_fat_id", "linkedin", "paid_social"],
  ["twclid", "x", "paid_social"],
  ["sccid", "snapchat", "paid_social"],
  ["epik", "pinterest", "paid_social"],
];

export type Attribution = {
  channel: Channel;
  source: string | null;
  clickId: string | null;
  referrerHost: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
};

export const DIRECT: Attribution = {
  channel: "direct",
  source: null,
  clickId: null,
  referrerHost: null,
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  utmTerm: null,
};

const utm = (params: URLSearchParams, name: string) =>
  params.get(name)?.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 100) || null;

// The referrer's host when it's outside the website: null for no referrer,
// a link within the site or one of its subdomains, or an unreadable value.
export function externalReferrerHost(
  referrer: string | null | undefined,
  pageHost: string,
  siteDomain: string,
): string | null {
  if (!referrer) return null;
  let host: string;
  try {
    host = stripWww(new URL(referrer).hostname.toLowerCase().replace(/\.$/, ""));
  } catch {
    return null;
  }
  if (!host || host === stripWww(pageHost.toLowerCase())) return null;
  if (host === siteDomain || host.endsWith(`.${siteDomain}`)) return null;
  return host.slice(0, 253);
}

// A visit's attribution from its landing URL's parameters and its external
// referrer host. Null when there's no evidence at all: no campaign
// parameters and no external referrer (a direct visit, or a page reached
// from within the site, which the caller tells apart).
export function classify(params: URLSearchParams, referrerHost: string | null): Attribution | null {
  // Parameter names are matched case-insensitively (ScCid, GCLID).
  const lower = new URLSearchParams();
  params.forEach((value, name) => {
    if (!lower.has(name.toLowerCase())) lower.set(name.toLowerCase(), value);
  });

  const fields = {
    referrerHost,
    utmSource: utm(lower, "utm_source"),
    utmMedium: utm(lower, "utm_medium"),
    utmCampaign: utm(lower, "utm_campaign"),
    utmContent: utm(lower, "utm_content"),
    utmTerm: utm(lower, "utm_term"),
  };
  const paidClick = PAID_CLICK_IDS.find(([name]) => lower.has(name));
  const clickId = paidClick?.[0] ?? (lower.has("fbclid") ? "fbclid" : null);
  const referrerPlatform = referrerHost ? platformOfHost(referrerHost) : null;

  // 1. UTM parameters.
  if (fields.utmSource || fields.utmMedium) {
    const source = fields.utmSource?.toLowerCase() ?? null;
    let platform = source ? platformOfSource(source) : referrerPlatform;
    // Google Business Profile links are often tagged utm_source=google with
    // the listing named in the medium (local, gbp) or campaign (gbp-listing).
    const hints = [fields.utmMedium, fields.utmCampaign].map(
      (value) => value?.toLowerCase().replace(/[\s-]+/g, "_") ?? "",
    );
    if (
      platform === "google" &&
      (LOCAL_MEDIUM.test(hints[0]) || hints.some((hint) => GBP_HINT.test(hint)))
    ) {
      platform = "google_business";
    }
    const channel = channelFromUtm(
      fields.utmMedium?.toLowerCase() ?? null,
      platform ? PLATFORMS[platform].kind : null,
    );
    return {
      ...fields,
      channel,
      // An unknown utm_source is reported as written (cleaned up).
      source: platform ?? (source ? source.replace(/[^a-z0-9._-]+/g, "_").slice(0, 60) : null),
      clickId,
    };
  }

  // 2. A paid click on an ad platform.
  if (paidClick) {
    return { ...fields, channel: paidClick[2], source: paidClick[1], clickId };
  }

  // 3. The referrer.
  if (referrerHost) {
    const platform = referrerPlatform;
    return {
      ...fields,
      channel: platform ? organicChannel(PLATFORMS[platform].kind) : "referral",
      source: platform ?? referrerHost,
      clickId,
    };
  }

  // 4. fbclid alone: a link opened from Facebook or Instagram (their apps
  // often send no referrer). Not proof of an ad: Meta adds it to all links.
  if (clickId === "fbclid") {
    return { ...fields, channel: "organic_social", source: "meta", clickId };
  }
  if (lower.has("igshid") || lower.has("igsh")) {
    return { ...fields, channel: "organic_social", source: "instagram", clickId };
  }
  return null;
}

// Display name of a source, e.g. "Google Ads", "Instagram", "yelp.com".
export function sourceLabel(source: string | null, channel: Channel | null): string {
  if (!channel) return "Unknown";
  if (!source) return CHANNEL_LABELS[channel];
  if (!isPlatform(source)) return source;
  const platform: Platform = PLATFORMS[source];
  if ((channel === "paid_search" || channel === "paid_social") && platform.ads) return platform.ads;
  return platform.name;
}

export function channelLabel(channel: Channel | null): string {
  return channel ? CHANNEL_LABELS[channel] : "Unknown";
}
