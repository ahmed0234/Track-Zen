import { geolocation, ipAddress } from "@vercel/functions";

import { events } from "@/db/schema";
import {
  deviceFromWidth,
  isBot,
  parseUserAgent,
} from "@/lib/analytics/user-agent";
import { visitorIdFor } from "@/lib/analytics/visitor";
import { getSiteForCollect } from "@/lib/dal/tracking";
import { getDb } from "@/lib/db";
import { hostnameMatchesDomain, stripWww } from "@/lib/domain";
import { isTrackingId } from "@/lib/tracking-id";

// Public ingestion endpoint for /t.js. It is called from customers' websites,
// so it has no Clerk session (proxy.ts skips it) and allows any origin. The
// browser sends only the tracking ID and page details; the site, and through
// it the account, is always resolved here from the tracking ID.
//
// Responses: 202 recorded, 204 ignored (reason in x-trackzen-ignored),
// 400 malformed, 413 too large. Ignored hits never error, so a disabled or
// misconfigured site can't break the page it's installed on.

const MAX_BODY = 4 * 1024;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function reply(status: number, extra?: Record<string, string>) {
  return new Response(null, {
    status,
    headers: { ...corsHeaders, "Cache-Control": "no-store", ...extra },
  });
}

const ignored = (reason: string) =>
  reply(204, { "x-trackzen-ignored": reason });

export function OPTIONS() {
  return reply(204);
}

type Payload = { t: string; u: URL; r: string | null; w: number | undefined };

function parsePayload(text: string): Payload | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { t, u, r, w } = data as Record<string, unknown>;

  if (!isTrackingId(t) || typeof u !== "string" || u.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  return {
    t,
    u: url,
    r: typeof r === "string" && r.length <= 2048 ? r : null,
    w:
      typeof w === "number" && Number.isFinite(w) && w > 0 && w < 20_000
        ? Math.round(w)
        : undefined,
  };
}

// The referrer's host, or null for direct traffic and links within the site.
function externalReferrer(referrer: string | null, page: URL): string | null {
  if (!referrer) return null;
  try {
    const host = stripWww(new URL(referrer).hostname.toLowerCase());
    return host && host !== stripWww(page.hostname.toLowerCase()) ? host : null;
  } catch {
    return null;
  }
}

const param = (url: URL, name: string) =>
  url.searchParams.get(name)?.trim().slice(0, 100) || null;

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return reply(413);
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413);

  const payload = parsePayload(text);
  if (!payload) return reply(400);

  const userAgent = request.headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return ignored("bot");

  const site = await getSiteForCollect(payload.t);
  if (!site) return ignored("unknown-site");
  if (!site.trackingEnabled) return ignored("tracking-disabled");
  // The tracking ID is public, so only accept pages on the site's own domain.
  if (!hostnameMatchesDomain(payload.u.hostname, site.domain)) {
    return ignored("domain-mismatch");
  }

  const geo = geolocation(request);
  const country = geo.country?.toUpperCase();
  const referrerHost = externalReferrer(payload.r, payload.u);

  try {
    await getDb()
      .insert(events)
      .values({
        siteId: site.id,
        type: "pageview",
        visitorId: await visitorIdFor({
          siteId: site.id,
          ip: ipAddress(request) ?? "unknown",
          userAgent,
        }),
        hostname: payload.u.hostname.toLowerCase(),
        pathname: payload.u.pathname.slice(0, 1024) || "/",
        referrerHost,
        utmSource: param(payload.u, "utm_source"),
        utmMedium: param(payload.u, "utm_medium"),
        utmCampaign: param(payload.u, "utm_campaign"),
        country: country && /^[A-Z]{2}$/.test(country) ? country : null,
        region: geo.countryRegion?.slice(0, 100) ?? null,
        city: geo.city?.slice(0, 100) ?? null,
        device: deviceFromWidth(payload.w, userAgent),
        ...parseUserAgent(userAgent),
      });
  } catch (error) {
    // The site may have been deleted since the cached lookup (foreign key).
    console.error("collect: insert failed", error);
    return ignored("unavailable");
  }

  return reply(202);
}
