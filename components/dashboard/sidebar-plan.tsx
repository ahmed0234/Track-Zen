import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { ArrowUpRight } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { getWorkspacePlan } from "@/lib/dal/billing";
import { getWorkspaceSites } from "@/lib/dal/sites";
import { can, getActiveWorkspace } from "@/lib/dal/workspaces";
import { formatPlanPrice } from "@/lib/plans";

// The sidebar's plan card: the workspace's plan, how much of its website
// allowance is used, and the way to more. Streams in with the layout; the
// layout has no error boundary of its own, so a failed read hides the card
// (and is logged) instead of taking down the dashboard.
export async function SidebarPlan() {
  let data;
  try {
    const workspace = await getActiveWorkspace();
    const [plan, sites] = await Promise.all([getWorkspacePlan(workspace), getWorkspaceSites()]);
    data = { ...plan, used: sites.length, isOwner: can(workspace, "billing:manage") };
  } catch (error) {
    // Redirects (signed out) and prerendering signals must pass through.
    unstable_rethrow(error);
    console.error("Couldn't load the plan for the sidebar", error);
    return null;
  }
  const { plan, websiteLimit, used, isOwner } = data;
  const full = used >= websiteLimit;
  const percent = websiteLimit === 0 ? 100 : Math.min(100, (used / websiteLimit) * 100);
  const top = plan.id === "business";

  return (
    <div className="relative overflow-hidden rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/8">
      {/* A crimson glow in the corner, as on the app background. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-16 size-40 bg-[radial-gradient(closest-side,var(--glow-4),transparent)]"
      />
      <div className="relative flex items-baseline justify-between gap-2">
        <p className="font-heading text-base font-semibold">{plan.name} plan</p>
        <p className="text-xs text-muted-foreground">
          {plan.price === 0 ? "Free" : `${formatPlanPrice(plan)}/month`}
        </p>
      </div>

      <div className="relative mt-3">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Websites</span>
          <span className={full ? "font-semibold text-foreground" : undefined}>
            {used} of {websiteLimit}
          </span>
        </div>
        <div
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Websites used"
          aria-valuemin={0}
          aria-valuemax={websiteLimit}
          aria-valuenow={used}
        >
          <div
            className={full ? "h-full rounded-full bg-signal" : "h-full rounded-full bg-primary"}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <Link
        href="/dashboard/billing"
        className={
          top || !isOwner
            ? "relative mt-4 flex h-9 items-center justify-center gap-1.5 rounded-xl border bg-background/60 text-sm font-semibold transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            : "relative mt-4 flex h-9 items-center justify-center gap-1.5 rounded-xl bg-signal text-sm font-semibold text-white shadow-[inset_0_1px_0_oklch(1_0_0/0.25)] transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
        }
      >
        {top ? "Manage plan" : isOwner ? "Upgrade plan" : "See plans"}
        <ArrowUpRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

export function SidebarPlanSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/8">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-1.5 w-full" />
      <Skeleton className="h-9 w-full rounded-xl" />
    </div>
  );
}
