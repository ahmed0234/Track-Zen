import "server-only";

import { eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { sites, workspaceBilling, workspaces } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { effectivePlanId, websiteLimit } from "@/lib/plans";

export type CollectSite = {
  id: string;
  domain: string;
  trackPageviews: boolean;
  trackConversions: boolean;
  // Beyond the workspace plan's website limit (after a downgrade or a lapsed
  // payment): collects nothing until the workspace upgrades or deletes other
  // websites. The oldest websites up to the limit keep collecting.
  overPlanLimit: boolean;
};


// The site a tracking ID belongs to, as the public collect endpoint needs it.
// Cached so page views don't each query `sites`; unknown IDs are cached as
// null too, so random IDs can't hammer the database. Site and billing changes
// expire the tag, so a toggle, a domain change or a new plan applies on the
// next page view.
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
      // Its position among the workspace's websites, oldest first (the same
      // order as the dashboard's getPausedSiteIds). Compared in SQL, at the
      // database's microsecond precision.
      before: sql<number>`(
        select count(*) from ${sites} as "older"
        where "older"."workspace_id" = ${sites.workspaceId}
          and ("older"."created_at", "older"."id") < (${sites.createdAt}, ${sites.id})
      )`.mapWith(Number),
      kind: workspaces.kind,
      plan: workspaceBilling.plan,
      status: workspaceBilling.status,
    })
    .from(sites)
    .innerJoin(workspaces, eq(workspaces.id, sites.workspaceId))
    .leftJoin(workspaceBilling, eq(workspaceBilling.workspaceId, sites.workspaceId))
    .where(eq(sites.trackingId, trackingId))
    .limit(1);
  if (!site) return null;
  const limit = websiteLimit(effectivePlanId(site), site.kind);

  return {
    id: site.id,
    domain: site.domain,
    trackPageviews: site.trackPageviews,
    trackConversions: site.trackConversions,
    overPlanLimit: site.before >= limit,
  };
}
