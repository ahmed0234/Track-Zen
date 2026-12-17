import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { sites, type Site } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { getActiveWorkspace } from "@/lib/dal/workspaces";

// Data Access Layer for sites. The exported functions resolve the active
// workspace themselves (from the signed session), so a caller can never ask
// for another workspace's sites. The cached readers they call are
// deliberately not exported.

declare const owned: unique symbol;

// A site already checked to belong to the active workspace. Analytics readers
// only accept this type, so they can't be called on an unchecked site ID.
export type OwnedSite = Site & { readonly [owned]: true };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

// The active workspace's sites, oldest first (the order plan limits count
// in). Redirects signed-out users to sign-in.
export async function getWorkspaceSites(): Promise<OwnedSite[]> {
  const workspace = await getActiveWorkspace();
  return (await sitesInWorkspace(workspace.id)) as OwnedSite[];
}

// Returns null when the site doesn't exist or belongs to another workspace.
// Pages turn both into a 404, so they don't reveal which IDs exist.
export async function getWorkspaceSite(siteId: string): Promise<OwnedSite | null> {
  if (!isUuid(siteId)) return null;
  const workspace = await getActiveWorkspace();
  return (await siteInWorkspace(workspace.id, siteId)) as OwnedSite | null;
}

async function sitesInWorkspace(workspaceId: string): Promise<Site[]> {
  "use cache";
  cacheTag(cacheTags.workspaceSites(workspaceId));
  cacheLife("hours");

  return getDb()
    .select()
    .from(sites)
    .where(eq(sites.workspaceId, workspaceId))
    .orderBy(asc(sites.createdAt), asc(sites.id));
}

async function siteInWorkspace(workspaceId: string, siteId: string): Promise<Site | null> {
  "use cache";
  cacheTag(cacheTags.site(siteId), cacheTags.workspaceSites(workspaceId));
  cacheLife("hours");

  const [site] = await getDb()
    .select()
    .from(sites)
    .where(and(eq(sites.id, siteId), eq(sites.workspaceId, workspaceId)))
    .limit(1);
  return site ?? null;
}
