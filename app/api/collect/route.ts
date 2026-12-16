import { geolocation, ipAddress } from "@vercel/functions";
import { and, eq, gt, sql } from "drizzle-orm";
import { connection } from "next/server";

import { conversionKind, elementPlacement, events } from "@/db/schema";
import {
  cleanSelector,
  cleanTarget,
  cleanText,
  oneOf,
  type ConversionKind,
  type ConversionType,
  type ElementPlacement,
} from "@/lib/analytics/conversions";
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
// GET  ?id=<tracking ID>  which kinds of data the site collects (see GET).
// POST                    one event: a page view, a CTA click or a form
//                         submission.
//
// POST responses: 202 recorded, 204 ignored (reason in x-trackzen-ignored),
// 400 malformed, 413 too large. Ignored hits never error, so a disabled or
// misconfigured site can't break the page it's installed on.

const MAX_BODY = 4 * 1024;

// A repeated conversion from the same visitor, element and page within this
// window is a duplicate (double clicks, a snippet installed twice, a form
// that reports success twice). The script already deduplicates; this also
// covers requests that don't come from it.
const DUPLICATE_WINDOW_SECONDS = 30;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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

// The site's collection switches, read by t.js before it sends anything:
// { "p": page views, "c": CTA clicks and form submissions }. Unknown IDs get
// both off. Browsers cache the answer for 5 minutes, so a site with several
// pages asks once; a switch change reaches open browsers within that time,
// and POST enforces it immediately anyway.
export async function GET(request: Request) {
  // Per request: the answer depends on the query string and the database.
  await connection();

  const id = new URL(request.url).searchParams.get("id");
  const site = isTrackingId(id) ? await getSiteForCollect(id) : null;
  return Response.json(
    { p: site?.trackPageviews ?? false, c: site?.trackConversions ?? false },
    {
      headers: {
        ...corsHeaders,
        "Cache-Control": "public, max-age=300",
      },
    },
  );
}

type Conversion = {
  type: ConversionType;
  label: string;
  kind: ConversionKind | null;
  placement: ElementPlacement | null;
  section: string | null;
  target: string | null;
  selector: string | null;
};

type Payload = {
  t: string;
  u: URL;
  r: string | null;
  w: number | undefined;
  // Absent for page views.
  conversion: Conversion | null;
};

function parseConversion(data: Record<string, unknown>): Conversion | null | false {
  const { e } = data;
  if (e === undefined || e === "p") return null;
  if (e !== "c" && e !== "f") return false;

  const type: ConversionType = e === "c" ? "cta_click" : "form_submit";
  const label = cleanText(data.n, 100) ?? (type === "form_submit" ? "Untitled form" : null);
  // A click without a name can't be reported.
  if (!label) return false;
  const kind = oneOf(data.k, conversionKind.enumValues);

  return {
    type,
    label,
    // Every tracked click has a purpose; forms may not have a known one.
    kind: kind ?? (type === "cta_click" ? "other" : null),
    placement: oneOf(data.l, elementPlacement.enumValues),
    section: cleanText(data.s, 80),
    target: cleanTarget(data.h),
    selector: cleanSelector(data.x),
  };
}

function parsePayload(text: string): Payload | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  const { t, u, r, w } = record;

  if (!isTrackingId(t) || typeof u !== "string" || u.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const conversion = parseConversion(record);
  if (conversion === false) return null;

  return {
    t,
    u: url,
    r: typeof r === "string" && r.length <= 2048 ? r : null,
    w:
      typeof w === "number" && Number.isFinite(w) && w > 0 && w < 20_000
        ? Math.round(w)
        : undefined,
    conversion,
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

async function isDuplicate(
  siteId: string,
  visitorId: string,
  pathname: string,
  conversion: Conversion,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: events.id })
    .from(events)
    .where(
      and(
        eq(events.siteId, siteId),
        // Literal, so the planner can use the partial conversions index.
        sql`${events.type} <> 'pageview'`,
        gt(
          events.occurredAt,
          sql`now() - make_interval(secs => ${DUPLICATE_WINDOW_SECONDS})`,
        ),
        eq(events.type, conversion.type),
        eq(events.visitorId, visitorId),
        eq(events.pathname, pathname),
        eq(events.elementLabel, conversion.label),
        conversion.placement
          ? eq(events.elementPlacement, conversion.placement)
          : sql`${events.elementPlacement} is null`,
      ),
    )
    .limit(1);
  return row !== undefined;
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return reply(413);
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413);

  const payload = parsePayload(text);
  if (!payload) return reply(400);
  const { conversion } = payload;

  const userAgent = request.headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return ignored("bot");

  const site = await getSiteForCollect(payload.t);
  if (!site) return ignored("unknown-site");
  // Each kind of data has its own switch; one never affects the other.
  if (conversion ? !site.trackConversions : !site.trackPageviews) {
    return ignored(conversion ? "conversions-disabled" : "pageviews-disabled");
  }
  // The tracking ID is public, so only accept pages on the site's own domain.
  if (!hostnameMatchesDomain(payload.u.hostname, site.domain)) {
    return ignored("domain-mismatch");
  }

  const geo = geolocation(request);
  const country = geo.country?.toUpperCase();
  const pathname = payload.u.pathname.slice(0, 1024) || "/";

  try {
    const visitorId = await visitorIdFor({
      siteId: site.id,
      ip: ipAddress(request) ?? "unknown",
      userAgent,
    });
    if (conversion && (await isDuplicate(site.id, visitorId, pathname, conversion))) {
      return ignored("duplicate");
    }

    await getDb()
      .insert(events)
      .values({
        siteId: site.id,
        type: conversion?.type ?? "pageview",
        visitorId,
        hostname: payload.u.hostname.toLowerCase(),
        pathname,
        referrerHost: externalReferrer(payload.r, payload.u),
        utmSource: param(payload.u, "utm_source"),
        utmMedium: param(payload.u, "utm_medium"),
        utmCampaign: param(payload.u, "utm_campaign"),
        country: country && /^[A-Z]{2}$/.test(country) ? country : null,
        region: geo.countryRegion?.slice(0, 100) ?? null,
        city: geo.city?.slice(0, 100) ?? null,
        device: deviceFromWidth(payload.w, userAgent),
        ...parseUserAgent(userAgent),
        ...(conversion && {
          conversionKind: conversion.kind,
          elementLabel: conversion.label,
          elementPlacement: conversion.placement,
          elementSection: conversion.section,
          elementTarget: conversion.target,
          elementSelector: conversion.selector,
        }),
      });
  } catch (error) {
    // The site may have been deleted since the cached lookup (foreign key).
    console.error("collect: insert failed", error);
    return ignored("unavailable");
  }

  return reply(202);
}
