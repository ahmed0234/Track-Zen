import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import Stripe from "stripe";

import { PLANS, type PaidPlanId } from "@/lib/plans";

// Stripe API client, built from STRIPE_API_KEY (the secret key: sk_test_… or
// sk_live_…, server only). Created on first use, so a build without the key
// still succeeds; cached for the process. It uses the API version the SDK is
// pinned to, which its types describe.
let client: Stripe | undefined;

export function getStripe(): Stripe {
  if (!client) {
    const key = process.env.STRIPE_API_KEY;
    if (!key) throw new Error("STRIPE_API_KEY is not set");
    client = new Stripe(key, {
      // Retries are safe: the SDK adds an idempotency key to each POST.
      maxNetworkRetries: 2,
      appInfo: { name: "TrackZen" },
    });
  }
  return client;
}

// The ID of a paid plan's monthly price, found by its lookup key. Prices are
// created once in the Stripe Dashboard; a price change there is a new price
// with the lookup key moved to it, which this picks up within the hour.
export async function priceIdForPlan(plan: PaidPlanId): Promise<string> {
  "use cache";
  cacheTag("stripe-prices");
  cacheLife("hours");

  const lookupKey = PLANS[plan].lookupKey!;
  const { data } = await getStripe().prices.list({
    lookup_keys: [lookupKey],
    active: true,
    limit: 1,
  });
  const price = data[0];
  if (!price) throw new Error(`No active Stripe price has the lookup key ${lookupKey}`);
  return price.id;
}
