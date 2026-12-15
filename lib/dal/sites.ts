import "server-only";

import { auth } from "@clerk/nextjs/server";
import { and, asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { sites, type Site } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";

// Data Access Layer for sites. The exported functions resolve the signed-in
// user themselves, so a caller can never ask for another user's data. The
// cached readers they call are deliberately not exported.

declare const owned: unique symbol;

// A site already checked to belong to the signed-in user. Analytics readers
// only accept this type, so they can't be called on an unchecked site ID.
export type OwnedSite = Site & { readonly [owned]: true };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

// Redirects signed-out users to sign-in.
export async function requireUserId(): Promise<string> {
  const { userId } = await auth.protect();
  return userId;
}

export async function getMySites(): Promise<OwnedSite[]> {
  const userId = await requireUserId();
  return (await sitesByOwner(userId)) as OwnedSite[];
}

// Returns null when the site doesn't exist or belongs to someone else. Pages
// turn both into a 404, so they don't reveal which IDs exist.
export async function getMySite(siteId: string): Promise<OwnedSite | null> {
  if (!isUuid(siteId)) return null;
  const userId = await requireUserId();
  return (await siteByOwner(userId, siteId)) as OwnedSite | null;
}

async function sitesByOwner(userId: string): Promise<Site[]> {
  "use cache";
  cacheTag(cacheTags.userSites(userId));
  cacheLife("hours");

  return getDb()
    .select()
    .from(sites)
    .where(eq(sites.ownerId, userId))
    .orderBy(asc(sites.createdAt));
}

async function siteByOwner(userId: string, siteId: string): Promise<Site | null> {
  "use cache";
  cacheTag(cacheTags.site(siteId), cacheTags.userSites(userId));
  cacheLife("hours");

  const [site] = await getDb()
    .select()
    .from(sites)
    .where(and(eq(sites.id, siteId), eq(sites.ownerId, userId)))
    .limit(1);
  return site ?? null;
}
