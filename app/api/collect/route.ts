import { geolocation, ipAddress } from "@vercel/functions";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { connection } from "next/server";

import { conversionKind, elementPlacement, events } from "@/db/schema";
import {
  classify,
  DIRECT,
  externalReferrerHost,
  type Attribution,
} from "@/lib/analytics/attribution";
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
import { hostnameMatchesDomain } from "@/lib/domain";
import { isTrackingId } from "@/lib/tracking-id";

// Public ingestion endpoint for /t.js. It is called from customers' websites,
// so it has no Clerk session (proxy.ts skips it) and allows any origin. The
// browser sends only the tracking ID and page details; the site, and through
// it the account, is always resolved here from the tracking ID.
//
// GET  ?id=<tracking ID>  which kinds of data the site collects (see GET).
// POST                    one event: a page view, a page view's engagement
//                         report (time and scroll depth), a CTA click or a
//                         form submission.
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
// { "p": page views and their engagement, "c": CTA clicks and form
// submissions }. Unknown IDs get
// both off. Browsers cache the answer for 5 minutes, so a site with several
// pages asks once; a switch change reaches open browsers within that time,
// and POST enforces it immediately anyway.
export async function GET(request: Request) {
  // Per request: the answer depends on the query string and the database.
  await connection();

  const id = new URL(request.url).searchParams.get("id");
  const found = isTrackingId(id) ? await getSiteForCollect(id) : null;
  // A website over its workspace plan's limit collects nothing.
  const site = found && !found.overPlanLimit ? found : null;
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

// A page view's engagement so far (cumulative; see db/schema.ts).
type Engagement = {
  engagedMs: number;
  scrollDepth: number;
};

const SCROLL_MILESTONES = [0, 25, 50, 75, 100];
const MAX_ENGAGED_MS = 3_600_000;

type Payload = {
  t: string;
  u: URL;
  r: string | null;
  w: number | undefined;
  // The page view's random key (page views and engagement reports). Absent
  // from scripts older than engagement tracking.
  i: string | null;
  // Page views: whether it's the entry (first page view of a page load).
  // Undefined from scripts older than attribution (cached for up to a day).
  n: boolean | undefined;
  // The page load's landing campaign parameters (a query string), sent with
  // entries and conversions. Undefined from older scripts.
  q: string | undefined;
  // Absent for page views.
  conversion: Conversion | null;
  // Engagement reports only.
  engagement: Engagement | null;
};

function parseEngagement(data: Record<string, unknown>): Engagement | false {
  const { m, d } = data;
  if (typeof m !== "number" || !Number.isFinite(m) || m < 0) return false;
  if (typeof d !== "number" || !SCROLL_MILESTONES.includes(d)) return false;
  return { engagedMs: Math.min(Math.round(m), MAX_ENGAGED_MS), scrollDepth: d };
}

function parseConversion(data: Record<string, unknown>): Conversion | null | false {
  const { e } = data;
  if (e === undefined || e === "p" || e === "g") return null;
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
  const { t, u, r, w, n, q, i } = record;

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
  const pageKey = typeof i === "string" && /^[a-z0-9]{8,32}$/.test(i) ? i : null;
  const engagement = record.e === "g" ? parseEngagement(record) : null;
  // An engagement report means nothing without its page view's key.
  if (engagement === false || (engagement && !pageKey)) return null;

  return {
    t,
    u: url,
    r: typeof r === "string" && r.length <= 2048 ? r : null,
    w:
      typeof w === "number" && Number.isFinite(w) && w > 0 && w < 20_000
        ? Math.round(w)
        : undefined,
    n: n === 1 ? true : n === 0 ? false : undefined,
    q: typeof q === "string" && q.length <= 1200 ? q : undefined,
    i: pageKey,
    conversion,
    engagement,
  };
}

function landingParams(payload: Payload): URLSearchParams {
  return payload.q !== undefined
    ? new URLSearchParams(payload.q)
    : payload.u.searchParams;
}

// A page view's attribution: set for entries, null for later page views of
// the same visit (their visit already has its entry).
function pageviewAttribution(payload: Payload, domain: string): Attribution | null {
  // A later page view of a single-page app.
  if (payload.n === false) return null;
  const referrerHost = externalReferrerHost(payload.r, payload.u.hostname, domain);
  const found = classify(landingParams(payload), referrerHost);
  if (found) return found;
  // No source. A page load nothing referred is a direct visit. One referred
  // by the site itself (the next page of a multi-page site) continues the
  // visit. Older scripts don't mark entries, so their page views without a
  // source stay unattributed.
  return payload.n === true && !payload.r ? DIRECT : null;
}

// The visitor's latest entry today that wasn't direct, else a direct one.
// Visitor IDs change every day, so this never reaches past today.
async function latestEntry(siteId: string, visitorId: string): Promise<Attribution | null> {
  const [row] = await getDb()
    .select({
      channel: events.channel,
      source: events.source,
      clickId: events.clickId,
      referrerHost: events.referrerHost,
      utmSource: events.utmSource,
      utmMedium: events.utmMedium,
      utmCampaign: events.utmCampaign,
      utmContent: events.utmContent,
      utmTerm: events.utmTerm,
    })
    .from(events)
    .where(
      and(
        eq(events.siteId, siteId),
        eq(events.visitorId, visitorId),
        // Literal, so the planner can use the partial entries index.
        sql`${events.type} = 'pageview' and ${events.channel} is not null`,
      ),
    )
    .orderBy(sql`${events.channel} = 'direct'`, desc(events.occurredAt))
    .limit(1);
  return row?.channel ? { ...row, channel: row.channel } : null;
}

// A conversion's attribution ("last non-direct touch" within the visitor's
// day): the page load's own source if it has one; else the visitor's latest
// entry; else direct when the page load had no referrer at all. Otherwise
// (reached from within the site, but no entry was recorded, e.g. page views
// are off) the source is unknown and stays null rather than being guessed.
async function conversionAttribution(
  payload: Payload,
  domain: string,
  siteId: string,
  visitorId: string,
): Promise<Attribution | null> {
  if (payload.q !== undefined) {
    const referrerHost = externalReferrerHost(payload.r, payload.u.hostname, domain);
    const own = classify(new URLSearchParams(payload.q), referrerHost);
    if (own) return own;
  }
  const entry = await latestEntry(siteId, visitorId);
  if (entry) return entry;
  return payload.q !== undefined && !payload.r ? DIRECT : null;
}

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
        // Literal, so the planner can use the partial index for CTA clicks
        // and form submissions.
        sql`${events.type} in ('cta_click', 'form_submit')`,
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
  const { conversion, engagement } = payload;

  const userAgent = request.headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return ignored("bot");

  const site = await getSiteForCollect(payload.t);
  if (!site) return ignored("unknown-site");
  if (site.overPlanLimit) return ignored("plan-limit");
  // Each kind of data has its own switch; one never affects the other.
  // Engagement belongs to page views.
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
    // Engagement reports aren't visits: they belong to their page view,
    // whose session carries the attribution.
    const attribution = engagement
      ? null
      : conversion
        ? await conversionAttribution(payload, site.domain, site.id, visitorId)
        : pageviewAttribution(payload, site.domain);

    await getDb()
      .insert(events)
      .values({
        siteId: site.id,
        type: conversion?.type ?? (engagement ? "engagement" : "pageview"),
        visitorId,
        hostname: payload.u.hostname.toLowerCase(),
        pathname,
        ...attribution,
        country: country && /^[A-Z]{2}$/.test(country) ? country : null,
        region: geo.countryRegion?.slice(0, 100) ?? null,
        city: geo.city?.slice(0, 100) ?? null,
        device: deviceFromWidth(payload.w, userAgent),
        ...parseUserAgent(userAgent),
        pageKey: conversion ? null : payload.i,
        ...(engagement && {
          engagedMs: engagement.engagedMs,
          scrollDepth: engagement.scrollDepth,
        }),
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
