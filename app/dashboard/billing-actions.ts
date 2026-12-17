"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { returnUrl } from "@/lib/app-url";
import {
  ensureStripeCustomer,
  forgetStripeCustomer,
  isMissingCustomer,
  syncStripeCustomer,
  workspaceTrackingTags,
  type SyncResult,
} from "@/lib/billing/sync";
import { getWorkspacePlan } from "@/lib/dal/billing";
import {
  can,
  getActiveWorkspace,
  getFreshRole,
  type ActiveWorkspace,
} from "@/lib/dal/workspaces";
import { isLiveSubscription, isPaidPlanId, PLANS, type PlanId } from "@/lib/plans";
import { getStripe, priceIdForPlan } from "@/lib/stripe";

// Billing actions. Like every Server Action they are public HTTP endpoints:
// each one authenticates, takes the workspace from the session (never from
// its arguments), and checks `billing:manage` (the owner) with the role as
// Clerk reports it now. The browser sends only a plan name, which is checked
// against TrackZen's own list; the price is looked up on the server, so no
// request can choose an amount or a price.

type Failure = { ok: false; error: string };
const fail = (error: string): Failure => ({ ok: false, error });

const BILLING_PATH = "/dashboard/billing";

async function billingOwner(): Promise<ActiveWorkspace | Failure> {
  const workspace = await getActiveWorkspace();
  const role = await getFreshRole(workspace);
  if (!role || !can({ role }, "billing:manage")) {
    return fail("Only the workspace's owner can manage its plan and billing.");
  }
  return workspace;
}

// Starts buying a paid plan, or switching to it if the workspace already
// pays. Redirects to Stripe (Checkout, or the portal's confirmation page);
// returns only on failure.
export async function choosePlan(planId: unknown): Promise<Failure> {
  if (!isPaidPlanId(planId)) return fail("Choose a plan.");
  const workspace = await billingOwner();
  if ("error" in workspace) return workspace;

  let url: string;
  try {
    // Bring the billing row up to date first, so a subscription whose
    // webhook hasn't arrived yet still counts and can't be bought twice.
    const { billing } = await getWorkspacePlan(workspace);
    let current: SyncResult | null = null;
    if (billing) {
      try {
        current = await syncStripeCustomer(billing.stripeCustomerId);
      } catch (error) {
        // The saved customer is gone (e.g. created in test mode before the
        // switch to live keys): start over with a new one.
        if (!isMissingCustomer(error)) throw error;
        await forgetStripeCustomer(workspace.id, billing.stripeCustomerId);
      }
    }
    const priceId = await priceIdForPlan(planId);

    if (billing && current?.subscriptionId && isLiveSubscription(current.status)) {
      url = await planChangeUrl(billing.stripeCustomerId, current.subscriptionId, priceId);
    } else {
      url = await checkoutUrl(workspace, priceId, planId);
    }
  } catch (error) {
    console.error("choosePlan failed", error);
    return fail("Couldn't open checkout. Please try again.");
  }
  redirect(url);
}

async function checkoutUrl(
  workspace: ActiveWorkspace,
  priceId: string,
  planId: PlanId,
): Promise<string> {
  const stripe = getStripe();
  const customer = await ensureStripeCustomer(workspace);
  // A checkout left open in another tab could otherwise be paid as a second
  // subscription. Only the newest one stays payable.
  const open = await stripe.checkout.sessions.list({ customer, status: "open", limit: 20 });
  await Promise.all(
    open.data.map((session) =>
      stripe.checkout.sessions
        .expire(session.id)
        .catch((error) => console.error("Couldn't expire an open checkout", error)),
    ),
  );

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: workspace.id,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: { workspaceId: workspace.id, plan: planId },
    subscription_data: { metadata: { workspaceId: workspace.id } },
    // Stripe fills in the session ID; the return page confirms it.
    success_url: returnUrl(`${BILLING_PATH}?checkout=success&session_id={CHECKOUT_SESSION_ID}`),
    cancel_url: returnUrl(`${BILLING_PATH}?checkout=canceled`),
  });
  if (!session.url) throw new Error(`Checkout session ${session.id} has no URL`);
  return session.url;
}

// The portal's page for confirming a switch to another plan: Stripe shows
// the prorated amount, and upgrades and downgrades follow the portal's
// settings. Falls back to the portal's home page if the portal isn't set up
// for plan switching.
async function planChangeUrl(
  customer: string,
  subscriptionId: string,
  priceId: string,
): Promise<string> {
  const stripe = getStripe();
  const returnTo = returnUrl(BILLING_PATH);
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const item = subscription.items.data[0];
  if (item && item.price.id !== priceId) {
    try {
      const session = await stripe.billingPortal.sessions.create({
        customer,
        return_url: returnTo,
        flow_data: {
          type: "subscription_update_confirm",
          subscription_update_confirm: {
            subscription: subscriptionId,
            items: [{ id: item.id, price: priceId, quantity: 1 }],
          },
          after_completion: {
            type: "redirect",
            redirect: { return_url: returnUrl(`${BILLING_PATH}?updated=1`) },
          },
        },
      });
      return session.url;
    } catch (error) {
      console.error("Couldn't open the plan switch; opening the portal instead", error);
    }
  }
  const session = await stripe.billingPortal.sessions.create({ customer, return_url: returnTo });
  return session.url;
}

// Opens Stripe's billing portal: card, invoices, plan changes, cancelling.
export async function openBillingPortal(): Promise<Failure> {
  const workspace = await billingOwner();
  if ("error" in workspace) return workspace;
  const { billing } = await getWorkspacePlan(workspace);
  if (!billing) return fail("This workspace has no billing account yet. Choose a plan first.");

  let url: string;
  try {
    const session = await getStripe().billingPortal.sessions.create({
      customer: billing.stripeCustomerId,
      return_url: returnUrl(`${BILLING_PATH}?updated=1`),
    });
    url = session.url;
  } catch (error) {
    if (isMissingCustomer(error)) {
      await forgetStripeCustomer(workspace.id, billing.stripeCustomerId);
      return fail("This workspace has no billing account yet. Choose a plan first.");
    }
    console.error("openBillingPortal failed", error);
    return fail("Couldn't open the billing portal. Please try again.");
  }
  redirect(url);
}

export type CheckoutConfirmation =
  | { status: "active"; plan: string }
  | { status: "pending" }
  | { status: "invalid" };

// Called by the page Stripe Checkout returns to. Arriving there proves
// nothing, so this asks Stripe about the session, checks it belongs to the
// active workspace, and syncs the subscription at once instead of waiting
// for the webhook (which does the same).
export async function confirmCheckout(sessionId: unknown): Promise<CheckoutConfirmation> {
  if (typeof sessionId !== "string" || !/^cs_[A-Za-z0-9_]{10,250}$/.test(sessionId)) {
    return { status: "invalid" };
  }
  const workspace = await getActiveWorkspace();

  let synced: SyncResult | null = null;
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    if (session.client_reference_id !== workspace.id) return { status: "invalid" };
    const customer =
      typeof session.customer === "string" ? session.customer : session.customer?.id;
    if (session.status !== "complete" || !customer) return { status: "pending" };
    synced = await syncStripeCustomer(customer);
  } catch (error) {
    console.error("confirmCheckout failed", error);
    return { status: "pending" };
  }
  if (!synced) return { status: "pending" };

  for (const tag of await workspaceTrackingTags(workspace.id)) updateTag(tag);
  refresh();
  return synced.plan === "free"
    ? { status: "pending" }
    : { status: "active", plan: PLANS[synced.plan].name };
}
