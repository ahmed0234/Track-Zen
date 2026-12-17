import { Suspense } from "react";
import type { Metadata } from "next";
import {
  AlertTriangle,
  CalendarClock,
  CalendarRange,
  Check,
  Globe,
  Minus,
  PauseCircle,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

import {
  ChoosePlanButton,
  CheckoutReturn,
  ManageBillingButton,
} from "@/components/dashboard/billing/billing-buttons";
import { InfoTip } from "@/components/dashboard/info-tip";
import { PageHeader } from "@/components/dashboard/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { cn } from "cn";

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

// What every plan includes, so the cards only need to show what differs.
const INCLUDED = [
  "Visitors, page views, sources and engagement",
  "Form submissions (conversions) and button clicks",
  "No cookies, no stored IP addresses",
];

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

      {/* Your plan and what it's used for. */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardDescription>Your plan</CardDescription>
            <CardTitle className="flex flex-wrap items-center gap-2 font-heading text-3xl font-bold tracking-tight">
              {plan.name}
              {billing?.status === "past_due" && <Badge variant="destructive">Payment due</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <p className="font-heading text-xl font-semibold tabular-nums">
              {formatPlanPrice(plan)}
              <span className="font-sans text-sm font-normal text-muted-foreground"> per month</span>
            </p>
            <p className="text-sm text-muted-foreground">
              {paying && billing?.currentPeriodEnd
                ? billing.cancelAt
                  ? `Ends on ${formatDate(billing.cancelAt)}.`
                  : `Renews automatically on ${formatDate(billing.currentPeriodEnd)}.`
                : "No subscription, nothing to pay."}
            </p>
            {!isOwner && (
              <p className="mt-3 text-sm text-muted-foreground">
                Only the workspace&apos;s owner can change its plan.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Usage</CardTitle>
            <CardDescription>How much of your plan this workspace is using.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-3">
            <Meter icon={Globe} label="Websites" used={sites.length} limit={siteLimit} />
            {people !== null ? (
              <Meter
                icon={Users}
                label="Team members"
                used={people}
                limit={plan.members}
                hint="People in this workspace, including you and anyone with a pending invitation."
              />
            ) : (
              <Fact icon={Users} label="Team members" value="Just you" />
            )}
            <Fact
              icon={CalendarRange}
              label="Report history"
              value={`${plan.historyDays} days`}
              hint="The longest date range you can view in reports. Older data is kept, not deleted."
            />
          </CardContent>
        </Card>
      </div>

      {/* The plans. */}
      <section aria-labelledby="plans-heading" className="flex flex-col gap-4">
        <div>
          <h2 id="plans-heading" className="text-2xl font-bold tracking-tight">
            {plan.id === "free" ? "Choose a plan" : "Change plan"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Billed monthly. Cancel or switch at any time.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
        <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Every plan includes:</span>
          {INCLUDED.map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <Check className="size-4 text-success" aria-hidden />
              {item}
            </span>
          ))}
        </p>
      </section>

      <ComparePlans current={plan.id} team={team} />

      <p className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Payments are handled by Stripe; TrackZen never sees your card.
          Upgrades apply at once (you pay the difference for the rest of the
          month); downgrades and cancellations apply at the end of the billing
          period. Websites over a lower plan&apos;s limit pause and keep their
          data.
        </span>
      </p>
    </div>
  );
}

function Meter({
  icon: Icon,
  label,
  used,
  limit,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  used: number;
  limit: number;
  hint?: string;
}) {
  const full = used >= limit;
  const percent = limit === 0 ? 100 : Math.min(100, (used / limit) * 100);
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
        {hint && <InfoTip label={label}>{hint}</InfoTip>}
      </p>
      <p className="font-heading text-2xl font-semibold tabular-nums">
        {used}
        <span className="font-sans text-sm font-normal text-muted-foreground"> of {limit}</span>
      </p>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={`${label} used`}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
      >
        <div
          className={cn("h-full rounded-full", full ? "bg-signal" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </div>
      {used > limit && <p className="text-xs font-medium text-destructive">Over your plan&apos;s limit</p>}
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
        {hint && <InfoTip label={label}>{hint}</InfoTip>}
      </p>
      <p className="font-heading text-2xl font-semibold">{value}</p>
    </div>
  );
}

// A plan's limits, for the cards and the comparison table.
function limitsOf(plan: Plan, team: boolean) {
  const sites = team ? websiteLimit(plan.id, "organization") : plan.websites;
  return {
    websites: sites === 0 ? "None in team workspaces" : plural(sites, "website"),
    people: plan.id === "free" ? "Just you" : `Up to ${plan.members} people`,
    history: `${plan.historyDays}-day reports`,
  };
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
  const popular = plan.id === "pro";
  const limits = limitsOf(plan, team);

  let action = null;
  if (isCurrent) {
    action = (
      <p className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-muted text-sm font-semibold text-muted-foreground">
        <Check className="size-4" aria-hidden />
        Your current plan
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
        variant={upgrade ? "signal" : "outline"}
        label={current === "free" ? `Choose ${plan.name}` : upgrade ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`}
      />
    );
  }

  const card = (
    <Card className={cn("h-full gap-5", isCurrent && "ring-0")}>
      <CardHeader className="gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="font-heading text-xl font-semibold">{plan.name}</CardTitle>
          {isCurrent ? (
            <Badge className="bg-signal text-white">Current</Badge>
          ) : (
            popular && <Badge variant="secondary">Most popular</Badge>
          )}
        </div>
        <CardDescription>{plan.tagline}</CardDescription>
        <p className="pt-3">
          <span className="font-heading text-4xl font-bold tracking-tight tabular-nums">
            {formatPlanPrice(plan)}
          </span>
          <span className="text-sm text-muted-foreground"> /month</span>
        </p>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-5">
        <ul className="flex flex-col gap-3 text-sm">
          <Limit icon={Globe} text={limits.websites} />
          <Limit icon={Users} text={limits.people} />
          <Limit icon={CalendarRange} text={limits.history} />
        </ul>
        {action && <div className="mt-auto">{action}</div>}
      </CardContent>
    </Card>
  );

  // The current plan is outlined with the signal.
  return isCurrent ? (
    <div className="rounded-[calc(var(--radius)*1.8+2px)] bg-signal p-[2px] shadow-float">{card}</div>
  ) : (
    card
  );
}

function Limit({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-3.5" aria-hidden />
      </span>
      {text}
    </li>
  );
}

function ComparePlans({ current, team }: { current: PlanId; team: boolean }) {
  const rows: { label: string; value: (plan: Plan) => React.ReactNode }[] = [
    { label: "Price per month", value: (plan) => formatPlanPrice(plan) },
    { label: "Websites", value: (plan) => limitsOf(plan, team).websites },
    { label: "Team members", value: (plan) => limitsOf(plan, team).people },
    { label: "Report history", value: (plan) => `${plan.historyDays} days` },
    { label: "Team workspaces", value: (plan) => <Yes when={plan.id !== "free"} /> },
    ...INCLUDED.map((label) => ({ label, value: () => <Yes when /> })),
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Compare plans</CardTitle>
        <CardDescription>Everything each plan includes, side by side.</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table className="min-w-xl">
          <TableHeader>
            <TableRow>
              <TableHead className="w-1/3">
                <span className="sr-only">Feature</span>
              </TableHead>
              {PLAN_IDS.map((id) => (
                <TableHead
                  key={id}
                  scope="col"
                  className={cn("text-center font-heading", id === current && "text-primary")}
                >
                  {PLANS[id].name}
                  {id === current && <span className="sr-only"> (current plan)</span>}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.label}>
                <TableHead scope="row" className="font-sans font-normal text-muted-foreground">
                  {row.label}
                </TableHead>
                {PLAN_IDS.map((id) => (
                  <TableCell
                    key={id}
                    className={cn("text-center tabular-nums", id === current && "bg-primary/5 font-medium")}
                  >
                    {row.value(PLANS[id])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Yes({ when }: { when: boolean }) {
  return when ? (
    <Check className="mx-auto size-4 text-success" aria-label="Included" />
  ) : (
    <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label="Not included" />
  );
}

function BillingSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading plan and billing">
      <Skeleton className="h-36 rounded-3xl" />
      <div className="grid gap-4 lg:grid-cols-5">
        <Skeleton className="h-48 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-48 rounded-2xl lg:col-span-3" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-80 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
