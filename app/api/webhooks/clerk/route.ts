import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { and, eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";

import { sites, workspaces } from "@/db/schema";
import { cancelWorkspaceSubscriptions } from "@/lib/billing/sync";
import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";

// Clerk webhook. Requests are verified with the signing secret in
// CLERK_WEBHOOK_SIGNING_SECRET. Subscribe the endpoint to `user.deleted` and
// `organization.deleted` in the Clerk Dashboard.
// - user.deleted: deletes the user's personal workspace, its websites and
//   (by cascade) their analytics. Organizations they owned stay with their
//   other members; their admins act as owners from then on.
// - organization.deleted: deletes the organization's workspace and websites.
//   (TrackZen deletes them itself when the owner deletes a workspace; this
//   covers deletions made elsewhere, such as the Clerk Dashboard.)
// Both first cancel the workspace's Stripe subscription, if it has one.
export async function POST(request: NextRequest) {
  let event;
  try {
    event = await verifyWebhook(request);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type === "user.deleted" && event.data.id) {
    const userId = event.data.id;
    await deleteWorkspace(userId);
    const released = await getDb()
      .update(workspaces)
      .set({ ownerUserId: null })
      .where(and(eq(workspaces.ownerUserId, userId), eq(workspaces.kind, "organization")))
      .returning({ clerkId: workspaces.clerkId });
    for (const workspace of released) {
      revalidateTag(cacheTags.workspace(workspace.clerkId), { expire: 0 });
    }
  }

  if (event.type === "organization.deleted" && event.data.id) {
    await deleteWorkspace(event.data.id);
  }

  return new Response(null, { status: 204 });
}

// Deletes the workspace of a Clerk user or organization ID, with its sites
// and their events (cascade), and drops their cached copies.
async function deleteWorkspace(clerkId: string) {
  const db = getDb();
  const [workspace] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.clerkId, clerkId));
  if (!workspace) return;

  // Stop Stripe charging for it first. If Stripe can't be reached this
  // throws, the webhook answers 500, and Clerk retries the whole deletion.
  await cancelWorkspaceSubscriptions(workspace.id);

  const deletedSites = await db
    .select({ id: sites.id, trackingId: sites.trackingId })
    .from(sites)
    .where(eq(sites.workspaceId, workspace.id));
  await db.delete(workspaces).where(eq(workspaces.id, workspace.id));

  revalidateTag(cacheTags.workspace(clerkId), { expire: 0 });
  revalidateTag(cacheTags.workspaceSites(workspace.id), { expire: 0 });
  for (const site of deletedSites) {
    revalidateTag(cacheTags.site(site.id), { expire: 0 });
    revalidateTag(cacheTags.tracking(site.trackingId), { expire: 0 });
    revalidateTag(cacheTags.stats(site.id), { expire: 0 });
  }
}
