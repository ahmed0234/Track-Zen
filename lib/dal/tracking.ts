import "server-only";

import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { sites } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";

export type CollectSite = {
  id: string;
  domain: string;
  trackPageviews: boolean;
  trackConversions: boolean;
};

// The site a tracking ID belongs to, as the public collect endpoint needs it.
// Cached so page views don't each query `sites`; unknown IDs are cached as
// null too, so random IDs can't hammer the database. Site actions expire the
// tag, so a toggle or domain change applies on the next page view.
export async function getSiteForCollect(
  trackingId: string,
): Promise<CollectSite | null> {
  "use cache";
  cacheTag(cacheTags.tracking(trackingId));
  cacheLife("minutes");

  const [site] = await getDb()
    .select({
      id: sites.id,
      domain: sites.domain,
      trackPageviews: sites.trackPageviews,
      trackConversions: sites.trackConversions,
    })
    .from(sites)
    .where(eq(sites.trackingId, trackingId))
    .limit(1);
  return site ?? null;
}
