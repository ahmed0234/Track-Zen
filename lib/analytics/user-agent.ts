// Small, dependency-free user-agent parsing. It only needs to name the major
// browsers and operating systems for the dashboard breakdowns; anything else
// is reported as "Other".

const BOT =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|uptime|curl|wget|python-requests|httpclient|axios|node-fetch|go-http|java\/|phantomjs|puppeteer|playwright|selenium/i;

export function isBot(userAgent: string): boolean {
  return userAgent.length < 10 || BOT.test(userAgent);
}

const BROWSERS: [RegExp, string][] = [
  [/edg(e|a|ios)?\//i, "Edge"],
  [/opr\/|opera/i, "Opera"],
  [/samsungbrowser/i, "Samsung Internet"],
  [/yabrowser/i, "Yandex"],
  [/vivaldi/i, "Vivaldi"],
  [/brave/i, "Brave"],
  [/firefox|fxios/i, "Firefox"],
  [/chrome|crios|chromium/i, "Chrome"],
  [/safari/i, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
  [/windows/i, "Windows"],
  [/iphone|ipad|ipod/i, "iOS"],
  [/android/i, "Android"],
  [/cros/i, "ChromeOS"],
  [/mac os x|macintosh/i, "macOS"],
  [/linux/i, "Linux"],
];

function match(userAgent: string, rules: [RegExp, string][]): string {
  return rules.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "Other";
}

export function parseUserAgent(userAgent: string) {
  return {
    browser: match(userAgent, BROWSERS),
    os: match(userAgent, SYSTEMS),
  };
}

// Device class from the viewport width the script reports, falling back to
// the user agent. Width reflects how the page was actually viewed.
export function deviceFromWidth(
  width: number | undefined,
  userAgent: string,
): "desktop" | "mobile" | "tablet" {
  if (width !== undefined) {
    if (width < 768) return "mobile";
    if (width < 1024) return "tablet";
    return "desktop";
  }
  if (/ipad|tablet/i.test(userAgent)) return "tablet";
  if (/mobi|iphone|android/i.test(userAgent)) return "mobile";
  return "desktop";
}
