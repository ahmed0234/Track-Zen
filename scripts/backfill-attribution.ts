// One-off: fills the attribution columns (channel, source…) of events
// recorded before attribution existed (migration 20261216161111_attribution).
// Safe to run again: it only touches rows whose channel is still null.
//
//   bun run db:backfill-attribution            apply
//   bun run db:backfill-attribution --dry-run  report only
//
// Rules, matching app/api/collect for old data:
// - A page view is an entry when it's the visitor's first that day, or when
//   it recorded an external referrer or UTM tags (old scripts sent those only
//   on a visit's first page view). Its attribution comes from those fields;
//   a first page view without any is direct. Other page views stay null.
// - A conversion gets the visitor's latest entry before it that day, non-
//   direct first, or stays null (unknown).
// Click IDs weren't stored before, so old ad clicks are classified from
// their UTM tags and referrer only.
import { and, asc, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { getDatabaseUrl } from "../db/connection";
import { events, sites } from "../db/schema";
import { classify, DIRECT, type Attribution } from "../lib/analytics/attribution";

const dryRun = process.argv.includes("--dry-run");
const pool = new Pool({ connectionString: getDatabaseUrl("unpooled"), max: 2 });
const db = drizzle({ client: pool });

const stats = { entries: 0, pageviewsSkipped: 0, conversions: 0, conversionsUnknown: 0 };

function fromStored(
  row: { referrerHost: string | null; utmSource: string | null; utmMedium: string | null; utmCampaign: string | null },
  domain: string,
): Attribution | null {
  const params = new URLSearchParams();
  if (row.utmSource) params.set("utm_source", row.utmSource);
  if (row.utmMedium) params.set("utm_medium", row.utmMedium);
  if (row.utmCampaign) params.set("utm_campaign", row.utmCampaign);
  // Old rows compared the referrer only with the page's host: drop referrals
  // from the site's own subdomains.
  const host = row.referrerHost;
  const external = host && host !== domain && !host.endsWith(`.${domain}`) ? host : null;
  return classify(params, external);
}

try {
  const allSites = await db.select({ id: sites.id, domain: sites.domain }).from(sites);
  for (const site of allSites) {
    const rows = await db
      .select({
        id: events.id,
        type: events.type,
        visitorId: events.visitorId,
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
      .where(eq(events.siteId, site.id))
      .orderBy(asc(events.visitorId), asc(events.occurredAt), asc(events.id));

    const updates: { id: number; attribution: Attribution }[] = [];
    let visitor: string | null = null;
    let seenPageview = false;
    let entries: Attribution[] = [];

    for (const row of rows) {
      if (row.visitorId !== visitor) {
        visitor = row.visitorId;
        seenPageview = false;
        entries = [];
      }
      if (row.type === "pageview") {
        const first = !seenPageview;
        seenPageview = true;
        if (row.channel) {
          // Only the attribution fields: they're written to conversions.
          entries.push({
            channel: row.channel,
            source: row.source,
            clickId: row.clickId,
            referrerHost: row.referrerHost,
            utmSource: row.utmSource,
            utmMedium: row.utmMedium,
            utmCampaign: row.utmCampaign,
            utmContent: row.utmContent,
            utmTerm: row.utmTerm,
          });
          continue;
        }
        const found = fromStored(row, site.domain);
        const attribution = found ?? (first ? DIRECT : null);
        if (!attribution) {
          stats.pageviewsSkipped++;
          continue;
        }
        entries.push(attribution);
        updates.push({ id: row.id, attribution });
        stats.entries++;
      } else if (row.type !== "engagement" && !row.channel) {
        // CTA clicks and form submissions. Engagement reports carry no
        // attribution: they belong to their page view's session.
        const attribution =
          entries.findLast((entry) => entry.channel !== "direct") ?? entries.at(-1) ?? null;
        if (!attribution) {
          stats.conversionsUnknown++;
          continue;
        }
        updates.push({ id: row.id, attribution });
        stats.conversions++;
      }
    }

    if (!dryRun) {
      for (const { id, attribution } of updates) {
        await db
          .update(events)
          .set(attribution)
          // Only rows still unattributed, so a concurrent ingestion wins.
          .where(and(eq(events.id, id), isNull(events.channel)));
      }
    }
    console.log(`${site.domain}: ${rows.length} events, ${updates.length} ${dryRun ? "to update" : "updated"}`);
  }
  console.log(
    `${dryRun ? "Dry run: " : ""}${stats.entries} entries attributed, ${stats.pageviewsSkipped} later page views left empty, ` +
      `${stats.conversions} conversions attributed, ${stats.conversionsUnknown} conversions left unknown.`,
  );
} finally {
  await pool.end();
}
