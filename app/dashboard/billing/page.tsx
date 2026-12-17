import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertTriangle, CalendarClock, Check, PauseCircle } from "lucide-react";

import {
  ChoosePlanButton,
  CheckoutReturn,
  ManageBillingButton,
} from "@/components/dashboard/billing/billing-buttons";
import { PageHeader } from "@/components/dashboard/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { getWorkspacePlan } from "@/lib/dal/billing";
import { getMembersData } from "@/lib/dal/members";
import { getWorkspaceSites } from "@/lib/dal/sites";
import { can, getActiveWorkspace, getWorkspaceName } from "@/lib/dal/workspaces";
import {
  formatPlanPrice,
  grantsPlan,
  PLAN_IDS,
  PLANS,
  websiteLimit,
  type Plan,
  type PlanId,
} from "@/lib/plans";

export const metadata: Metadata = {
  title: "Plan & billing",
};

// The active workspace's plan, usage and the plans to choose from. Billing
// is per workspace; only its owner changes it (the actions check again).
export default function BillingPage({ searchParams }: PageProps<"/dashboard/billing">) {
  return (
    <Suspense fallback={<BillingSkeleton />}>
      <Billing searchParams={searchParams} />
    </Suspense>
  );
}

const formatDate = (date: Date) =>
  date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

async function Billing({ searchParams }: Pick<PageProps<"/dashboard/billing">, "searchParams">) {
  const workspace = await getActiveWorkspace();
  const [{ plan, billing, websiteLimit: siteLimit }, sites, name, query] = await Promise.all([
    getWorkspacePlan(workspace),
    getWorkspaceSites(),
    getWorkspaceName(workspace),
    searchParams,
  ]);
  const team = workspace.kind === "organization";
  // People in a team workspace, pending invitations included (as the limit
  // counts them).
  const people = team
    ? await getMembersData(workspace).then(
        (data) =>
          data.members.length + data.invitations.filter((invitation) => !invitation.expired).length,
      )
    : null;
  const isOwner = can(workspace, "billing:manage");
  const paying = grantsPlan(billing?.status) && plan.id !== "free";
  const pausedSites = sites.slice(siteLimit);
  const sessionId = typeof query.session_id === "string" ? query.session_id : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Plan & billing"
        description={
          <>
            Plans are per workspace.{" "}
            <span className="font-medium text-foreground">
              {team ? name : "Your personal workspace"}
            </span>{" "}
            is on the <span className="font-medium text-foreground">{plan.name}</span> plan.
          </>
        }
        actions={isOwner && billing ? <ManageBillingButton /> : undefined}
      />

      {query.checkout === "success" && sessionId && <CheckoutReturn sessionId={sessionId} />}
      {query.checkout === "canceled" && (
        <Alert>
          <AlertTitle>Checkout canceled</AlertTitle>
          <AlertDescription>You weren&apos;t charged. Choose a plan whenever you&apos;re ready.</AlertDescription>
        </Alert>
      )}
      {billing?.status === "past_due" && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Your last payment failed</AlertTitle>
          <AlertDescription>
            Stripe will retry it over the next few days. Update your card in
            Manage billing to keep the {plan.name} plan; if every retry fails,
            the workspace moves to Free.
          </AlertDescription>
        </Alert>
      )}
      {paying && billing?.cancelAt && (
        <Alert>
          <CalendarClock />
          <AlertTitle>Your {plan.name} plan ends on {formatDate(billing.cancelAt)}</AlertTitle>
          <AlertDescription>
            You keep it until then, and the workspace moves to Free afterwards.
            To keep it, renew in Manage billing.
          </AlertDescription>
        </Alert>
      )}
      {pausedSites.length > 0 && (
        <Alert variant="destructive">
          <PauseCircle />
          <AlertTitle>
            {plural(pausedSites.length, "website")} over your plan&apos;s limit{" "}
            {pausedSites.length === 1 ? "isn't" : "aren't"} collecting data
          </AlertTitle>
          <AlertDescription>
            {pausedSites.map((site) => site.name).join(", ")}.{" "}
            {siteLimit === 0
              ? "Team workspaces need a paid plan."
              : `The ${plan.name} plan includes ${plural(siteLimit, "website")}, and the oldest ones keep tracking.`}{" "}
            Their data is kept. Upgrade, or delete other websites, to resume.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Current plan</CardDescription>
            <CardTitle className="flex items-center gap-2 font-heading text-2xl font-bold">
              {plan.name}
              {billing?.status === "past_due" && <Badge variant="destructive">Payment due</Badge>}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {paying && billing?.currentPeriodEnd
                ? billing.cancelAt
                  ? `${formatPlanPrice(plan)}/month · ends ${formatDate(billing.cancelAt)}`
                  : `${formatPlanPrice(plan)}/month · renews ${formatDate(billing.currentPeriodEnd)}`
                : "No subscription. Free forever."}
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <Usage label="Websites" used={sites.length} limit={siteLimit} />
            {people !== null && <Usage label="Team members" used={people} limit={plan.members} />}
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Report history</span>
              <span className="text-muted-foreground">{plan.historyDays} days</span>
            </div>
          </CardContent>
          {!isOwner && (
            <CardFooter>
              <p className="text-sm text-muted-foreground">
                Only the workspace&apos;s owner can change its plan.
              </p>
            </CardFooter>
          )}
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {PLAN_IDS.map((id) => (
            <PlanCard
              key={id}
              plan={PLANS[id]}
              current={plan.id}
              team={team}
              isOwner={isOwner}
              hasBilling={!!billing}
            />
          ))}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Payments are handled by Stripe; TrackZen never sees your card. Upgrades
        apply at once (you pay the difference for the rest of the month);
        downgrades and cancellations apply at the end of the billing period.
        Websites over a lower plan&apos;s limit pause, and keep their data.
      </p>
    </div>
  );
}

function Usage({ label, used, limit }: { label: string; used: number; limit: number }) {
  const over = used > limit;
  return (
    <Progress value={limit === 0 ? (used > 0 ? 100 : 0) : Math.min(100, (used / limit) * 100)}>
      <ProgressLabel>{label}</ProgressLabel>
      <ProgressValue className={over ? "text-destructive" : undefined}>
        {() => `${used} of ${limit}`}
      </ProgressValue>
    </Progress>
  );
}

function planFeatures(plan: Plan, team: boolean): string[] {
  const sites = team ? websiteLimit(plan.id, "organization") : plan.websites;
  return [
    sites === 0
      ? "No websites in team workspaces"
      : plan.id === "free"
        ? "1 website in your personal workspace"
        : plural(sites, "website"),
    plan.id === "free" ? "Just you" : `Team workspaces with up to ${plan.members} people`,
    `${plan.historyDays}-day reports`,
    "Visitors, sources, pages and engagement",
    "Conversions: form submissions and CTA clicks",
    "No cookies, no stored IP addresses",
  ];
}

function PlanCard({
  plan,
  current,
  team,
  isOwner,
  hasBilling,
}: {
  plan: Plan;
  current: PlanId;
  team: boolean;
  isOwner: boolean;
  hasBilling: boolean;
}) {
  const isCurrent = plan.id === current;
  const upgrade = plan.price > PLANS[current].price;

  let action = null;
  if (isCurrent) {
    action = (
      <p className="flex h-10 w-full items-center justify-center rounded-lg bg-muted text-sm font-medium">
        Current plan
      </p>
    );
  } else if (!isOwner) {
    action = null;
  } else if (plan.id === "free") {
    // Going back to Free is cancelling, in Stripe's portal.
    action = hasBilling ? <ManageBillingButton label="Cancel in billing portal" /> : null;
  } else {
    action = (
      <ChoosePlanButton
        plan={plan.id}
        variant={upgrade ? "default" : "outline"}
        label={current === "free" ? `Choose ${plan.name}` : upgrade ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`}
      />
    );
  }

  return (
    <Card className={isCurrent ? "ring-2 ring-primary" : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-heading text-lg font-semibold">
          {plan.name}
          {plan.id === "pro" && !isCurrent && <Badge variant="secondary">Popular</Badge>}
        </CardTitle>
        <CardDescription>{plan.tagline}</CardDescription>
        <p className="pt-2">
          <span className="font-heading text-3xl font-bold">{formatPlanPrice(plan)}</span>
          <span className="text-sm text-muted-foreground"> /month</span>
        </p>
      </CardHeader>
      <CardContent className="flex-1">
        <ul className="flex flex-col gap-2 text-sm">
          {planFeatures(plan, team).map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              {feature}
            </li>
          ))}
        </ul>
      </CardContent>
      {action && <CardFooter>{action}</CardFooter>}
    </Card>
  );
}

function BillingSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading plan and billing">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-[36rem] rounded-xl lg:col-span-2" />
      </div>
    </div>
  );
}
