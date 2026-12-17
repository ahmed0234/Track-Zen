import "server-only";

import { eq } from "drizzle-orm";
import { cache } from "react";

import { workspaceBilling, type WorkspaceBilling } from "@/db/schema";
import { getDb } from "@/lib/db";
import { getWorkspaceSites } from "@/lib/dal/sites";
import { getActiveWorkspace, type ActiveWorkspace } from "@/lib/dal/workspaces";
import { effectivePlanId, PLANS, websiteLimit, type Plan } from "@/lib/plans";

// The active workspace's plan, as pages and Server Actions need it. Read
// fresh from the database on every request (one primary-key lookup), so a
// purchase or cancellation shows on the next page load without cache tags.
// "What the plan allows" lives here; "who may act" stays in can().

export type WorkspacePlan = {
  plan: Plan;
  // Null until the workspace's first checkout.
  billing: WorkspaceBilling | null;
  // Websites the workspace may have (Free: 1 in the personal workspace, 0 in
  // a team workspace).
  websiteLimit: number;
};

const billingRow = cache(async (workspaceId: string): Promise<WorkspaceBilling | null> => {
  const [row] = await getDb()
    .select()
    .from(workspaceBilling)
    .where(eq(workspaceBilling.workspaceId, workspaceId))
    .limit(1);
  return row ?? null;
});

export async function getWorkspacePlan(workspace?: ActiveWorkspace): Promise<WorkspacePlan> {
  const active = workspace ?? (await getActiveWorkspace());
  const billing = await billingRow(active.id);
  const planId = effectivePlanId(billing);
  return {
    plan: PLANS[planId],
    billing,
    websiteLimit: websiteLimit(planId, active.kind),
  };
}

// Websites beyond the plan's limit, e.g. after a downgrade or a lapsed
// payment. The oldest ones up to the limit keep collecting; these stop
// collecting new data (the collect endpoint applies the same rule, see
// lib/dal/tracking.ts) but keep all their data, and resume after an upgrade
// or when other websites are deleted.
export async function getPausedSiteIds(): Promise<Set<string>> {
  const [sites, { websiteLimit: limit }] = await Promise.all([
    getWorkspaceSites(),
    getWorkspacePlan(),
  ]);
  return new Set(sites.slice(limit).map((site) => site.id));
}
