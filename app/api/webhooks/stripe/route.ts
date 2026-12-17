import { revalidateTag } from "next/cache";
import type Stripe from "stripe";

import { syncStripeCustomer, workspaceTrackingTags } from "@/lib/billing/sync";
import { getStripe } from "@/lib/stripe";

// Stripe webhook (Dashboard: Developers → Webhooks, endpoint
// https://<app>/api/webhooks/stripe). Not behind auth.protect(): Stripe is
// not a signed-in user. The signature is its authentication: it is checked
// against the raw body with STRIPE_WEBHOOK_SECRET, and the SDK rejects
// signatures older than 5 minutes, so an old request can't be replayed.
//
// Every handled event runs the same sync: fetch the customer's subscription
// from Stripe and overwrite its workspace's billing row. The event's own
// payload is never trusted for the plan, so duplicate, retried and
// out-of-order deliveries are harmless.
//
// 200: handled or deliberately ignored. 400: bad signature. 500: the sync
// failed (Stripe or the database was unreachable); Stripe retries for up to
// 3 days.

const HANDLED = new Set<Stripe.Event["type"]>([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
]);

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("STRIPE_WEBHOOK_SECRET is not set");
    return new Response("Webhook not configured", { status: 500 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  // The exact bytes Stripe signed: read as text, before any JSON parsing.
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = await getStripe().webhooks.constructEventAsync(body, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (!HANDLED.has(event.type)) return Response.json({ received: true });
  const customerId = customerOf(event.data.object);
  if (!customerId) return Response.json({ received: true });

  let synced;
  try {
    synced = await syncStripeCustomer(customerId);
  } catch (error) {
    console.error(`Stripe sync failed for ${event.type} ${event.id}`, error);
    return new Response("Sync failed", { status: 500 });
  }
  if (synced) {
    // Whether the workspace's websites collect depends on its plan.
    for (const tag of await workspaceTrackingTags(synced.workspaceId)) {
      revalidateTag(tag, { expire: 0 });
    }
  }
  return Response.json({ received: true });
}

// The customer ID on a Checkout Session, Subscription or Invoice.
function customerOf(object: unknown): string | null {
  const customer = (object as { customer?: string | { id: string } | null }).customer;
  if (!customer) return null;
  return typeof customer === "string" ? customer : customer.id;
}
