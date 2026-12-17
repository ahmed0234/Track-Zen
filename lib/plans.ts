// TrackZen's plans: what each one allows. The single source of plan limits,
// imported by the server (enforcement) and the browser (display). No server
// imports here.
//
// Billing is per workspace. Free is not a Stripe product: it is what a
// workspace has without a paid subscription. Each paid plan is a Stripe
// product with one monthly price, found by its lookup key, so the same code
// works in test and live mode (whose price IDs differ). The prices shown here
// are for display; Stripe charges the price behind the lookup key.

export const PLAN_IDS = ["free", "starter", "pro", "business"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const PAID_PLAN_IDS = ["starter", "pro", "business"] as const;
export type PaidPlanId = (typeof PAID_PLAN_IDS)[number];

export type Plan = {
  id: PlanId;
  name: string;
  // USD per month, for display.
  price: number;
  tagline: string;
  // Websites per workspace. Free allows its one website in the personal
  // workspace only (see websiteLimit).
  websites: number;
  // People in a team workspace, the owner included, counting pending
  // invitations. Clerk's own organization limit applies too.
  members: number;
  // The longest report range the dashboard offers, in days.
  historyDays: number;
  // The Stripe price's lookup key; null for Free.
  lookupKey: string | null;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    price: 0,
    tagline: "Try TrackZen on one website.",
    websites: 1,
    members: 1,
    historyDays: 30,
    lookupKey: null,
  },
  starter: {
    id: "starter",
    name: "Starter",
    price: 3.99,
    tagline: "For individuals and small businesses.",
    websites: 3,
    members: 3,
    historyDays: 90,
    lookupKey: "starter_monthly",
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: 5.99,
    tagline: "For growing businesses with several websites.",
    websites: 10,
    members: 10,
    historyDays: 90,
    lookupKey: "pro_monthly",
  },
  business: {
    id: "business",
    name: "Business",
    price: 10,
    tagline: "For agencies and teams managing many websites.",
    websites: 50,
    members: 20,
    historyDays: 90,
    lookupKey: "business_monthly",
  },
};

export function isPaidPlanId(value: unknown): value is PaidPlanId {
  return typeof value === "string" && (PAID_PLAN_IDS as readonly string[]).includes(value);
}

// The paid plan a Stripe price stands for, from its lookup key.
export function planForLookupKey(lookupKey: string | null | undefined): PaidPlanId | null {
  return PAID_PLAN_IDS.find((id) => PLANS[id].lookupKey === lookupKey) ?? null;
}

// Stripe subscription statuses that keep a paid plan. past_due keeps it while
// Stripe retries the failed payment; after the last retry Stripe cancels the
// subscription (or marks it unpaid), which drops the workspace to Free.
const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

export function grantsPlan(status: string | null | undefined): boolean {
  return !!status && PAID_STATUSES.has(status);
}

// Subscriptions that still exist and can be changed (so a new checkout would
// create a second one). Everything else has ended or never started.
const LIVE_STATUSES = new Set(["active", "trialing", "past_due", "unpaid", "paused"]);

export function isLiveSubscription(status: string | null | undefined): boolean {
  return !!status && LIVE_STATUSES.has(status);
}

// The plan a workspace is on, from its billing row.
export function effectivePlanId(
  billing: { plan: PaidPlanId | null; status: string | null } | null | undefined,
): PlanId {
  return billing?.plan && grantsPlan(billing.status) ? billing.plan : "free";
}

// Websites a workspace may have. A team workspace needs a paid plan: Free's
// one website is for the personal workspace, or anyone could create
// workspaces for unlimited free websites.
export function websiteLimit(plan: PlanId, kind: "personal" | "organization"): number {
  return plan === "free" && kind === "organization" ? 0 : PLANS[plan].websites;
}

export function formatPlanPrice(plan: Plan): string {
  return plan.price === 0 ? "$0" : `$${plan.price.toFixed(2).replace(/\.00$/, "")}`;
}
