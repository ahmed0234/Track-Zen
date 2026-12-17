import "server-only";

import { and, eq } from "drizzle-orm";
import Stripe from "stripe";

import { sites, workspaceBilling } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import { getClerk } from "@/lib/clerk";
import { getDb } from "@/lib/db";
import { getWorkspaceName, type ActiveWorkspace } from "@/lib/dal/workspaces";
import { effectivePlanId, isLiveSubscription, planForLookupKey, type PlanId } from "@/lib/plans";
import { getStripe } from "@/lib/stripe";

// The only writer of workspace_billing. Stripe is the source of truth: every
// webhook event and every checkout return runs syncStripeCustomer, which
// fetches the customer's subscriptions from Stripe and overwrites the row.
// Duplicate, retried and out-of-order events therefore all end in the same
// state, and syncs of one customer run one at a time (a row lock), so an
// older fetch can't overwrite a newer one.

// The workspace's Stripe customer, created on its first checkout. The
// idempotency key makes concurrent first clicks get the same customer, and
// the primary key on workspace_id keeps one row per workspace.
export async function ensureStripeCustomer(workspace: ActiveWorkspace): Promise<string> {
  const db = getDb();
  const existing = await customerIdOf(workspace.id);
  if (existing) return existing;

  // Receipts and billing emails go to the owner (or, in a team workspace
  // whose owner deleted their account, the admin acting as owner).
  const ownerId = workspace.ownerUserId ?? workspace.userId;
  const [owner, workspaceName] = await Promise.all([
    getClerk()
      .users.getUser(ownerId)
      .catch(() => null),
    getWorkspaceName(workspace),
  ]);
  const customer = await getStripe().customers.create(
    {
      email: owner?.primaryEmailAddress?.emailAddress,
      name: workspace.orgId ? workspaceName : owner?.fullName || undefined,
      metadata: { workspaceId: workspace.id, clerkId: workspace.orgId ?? workspace.userId },
    },
    { idempotencyKey: `trackzen-workspace-customer/${workspace.id}` },
  );
  await db
    .insert(workspaceBilling)
    .values({ workspaceId: workspace.id, stripeCustomerId: customer.id })
    .onConflictDoNothing({ target: workspaceBilling.workspaceId });
  const id = await customerIdOf(workspace.id);
  if (!id) throw new Error(`Couldn't save the Stripe customer of workspace ${workspace.id}`);
  return id;
}

// True when Stripe says a customer doesn't exist with the current key: it
// was deleted in the Dashboard, or it was created in test mode and the app
// now runs with live keys (test and live are separate sets of data).
export function isMissingCustomer(error: unknown): boolean {
  return (
    error instanceof Stripe.errors.StripeInvalidRequestError &&
    error.code === "resource_missing" &&
    error.param === "customer"
  );
}

// Drops a workspace's billing row whose Stripe customer no longer exists, so
// its next checkout creates a new customer. Such a row grants nothing: a
// customer Stripe doesn't have has no subscription to pay for a plan.
export async function forgetStripeCustomer(workspaceId: string, customerId: string): Promise<void> {
  console.warn(`Stripe customer ${customerId} of workspace ${workspaceId} no longer exists; forgetting it`);
  await getDb()
    .delete(workspaceBilling)
    .where(
      and(
        eq(workspaceBilling.workspaceId, workspaceId),
        eq(workspaceBilling.stripeCustomerId, customerId),
      ),
    );
}

async function customerIdOf(workspaceId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ id: workspaceBilling.stripeCustomerId })
    .from(workspaceBilling)
    .where(eq(workspaceBilling.workspaceId, workspaceId))
    .limit(1);
  return row?.id ?? null;
}

// What the sync wrote.
export type SyncResult = {
  workspaceId: string;
  plan: PlanId;
  subscriptionId: string | null;
  status: string | null;
};

// Copies the customer's current subscription from Stripe into its
// workspace's billing row. Returns null for a customer TrackZen doesn't know
// (created elsewhere, or its workspace was deleted).
export async function syncStripeCustomer(customerId: string): Promise<SyncResult | null> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({ workspaceId: workspaceBilling.workspaceId })
      .from(workspaceBilling)
      .where(eq(workspaceBilling.stripeCustomerId, customerId))
      .for("update");
    if (!row) return null;

    // Newest first. A customer normally has one subscription; ended ones
    // remain listed (status "all").
    const { data } = await getStripe().subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 20,
    });
    const subscription = currentSubscription(data);
    const values = subscription ? subscriptionValues(subscription) : EMPTY;
    await tx
      .update(workspaceBilling)
      .set(values)
      .where(eq(workspaceBilling.workspaceId, row.workspaceId));
    return {
      workspaceId: row.workspaceId,
      plan: effectivePlanId(values),
      subscriptionId: values.stripeSubscriptionId,
      status: values.status,
    };
  });
}

const EMPTY = {
  stripeSubscriptionId: null,
  stripePriceId: null,
  plan: null,
  status: null,
  currentPeriodEnd: null,
  cancelAt: null,
};

// The subscription that decides the plan: the newest one that still exists,
// else the newest ended one (so the page can say when it ended).
function currentSubscription(subscriptions: Stripe.Subscription[]): Stripe.Subscription | null {
  const newest = [...subscriptions].sort((a, b) => b.created - a.created);
  const live = newest.filter((subscription) => isLiveSubscription(subscription.status));
  if (live.length > 1) {
    // Checkout refuses a second subscription, so this needs a person: refund
    // and cancel the extra one in the Stripe Dashboard.
    console.error(
      `Stripe customer ${live[0].customer} has ${live.length} live subscriptions; using the newest`,
    );
  }
  return live[0] ?? newest[0] ?? null;
}

function subscriptionValues(subscription: Stripe.Subscription) {
  // TrackZen's subscriptions have exactly one item: the plan's price.
  const item = subscription.items.data[0];
  const price = item?.price;
  const plan = planForLookupKey(price?.lookup_key);
  if (item && !plan) {
    console.error(
      `Subscription ${subscription.id} uses price ${price?.id}, which has no TrackZen lookup key`,
    );
  }
  const periodEnd = item?.current_period_end ?? null;
  const cancelAt =
    subscription.cancel_at ?? (subscription.cancel_at_period_end ? periodEnd : null);
  return {
    stripeSubscriptionId: subscription.id,
    stripePriceId: price?.id ?? null,
    plan,
    status: subscription.status,
    currentPeriodEnd: fromUnix(periodEnd),
    cancelAt: fromUnix(cancelAt),
  };
}

const fromUnix = (seconds: number | null) => (seconds ? new Date(seconds * 1000) : null);

// Cancels every subscription of a workspace at once, before the workspace is
// deleted, so Stripe stops charging for it. Throws if Stripe can't be
// reached; callers then keep the workspace and retry.
export async function cancelWorkspaceSubscriptions(workspaceId: string): Promise<void> {
  const customerId = await customerIdOf(workspaceId);
  if (!customerId) return;
  const stripe = getStripe();
  try {
    for await (const subscription of stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 100,
    })) {
      if (isLiveSubscription(subscription.status) || subscription.status === "incomplete") {
        await stripe.subscriptions.cancel(subscription.id);
      }
    }
  } catch (error) {
    // A customer Stripe doesn't have has nothing left to charge.
    if (!isMissingCustomer(error)) throw error;
  }
}

// Cache tags of the collect endpoint's copies of a workspace's websites:
// whether a website collects depends on the plan (and on how many websites
// the workspace has), so expire them when either changes.
export async function workspaceTrackingTags(workspaceId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ trackingId: sites.trackingId })
    .from(sites)
    .where(eq(sites.workspaceId, workspaceId));
  return rows.map((row) => cacheTags.tracking(row.trackingId));
}
