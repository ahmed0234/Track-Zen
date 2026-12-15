import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";

import { sites } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";

// Clerk webhook: when a user deletes their account, delete their websites and
// (by cascade) all of their analytics. Requests are verified with the signing
// secret in CLERK_WEBHOOK_SIGNING_SECRET. Subscribe the endpoint to
// `user.deleted` in the Clerk Dashboard.
export async function POST(request: NextRequest) {
  let event;
  try {
    event = await verifyWebhook(request);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type === "user.deleted" && event.data.id) {
    const userId = event.data.id;
    const deleted = await getDb()
      .delete(sites)
      .where(eq(sites.ownerId, userId))
      .returning({ id: sites.id, trackingId: sites.trackingId });

    revalidateTag(cacheTags.userSites(userId), { expire: 0 });
    for (const site of deleted) {
      revalidateTag(cacheTags.site(site.id), { expire: 0 });
      revalidateTag(cacheTags.tracking(site.trackingId), { expire: 0 });
      revalidateTag(cacheTags.stats(site.id), { expire: 0 });
    }
  }

  return new Response(null, { status: 204 });
}
