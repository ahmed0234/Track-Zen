import type { Metadata } from "next";
import Link from "next/link";
import { Code2, Globe, LineChart, Lock } from "lucide-react";

import { createSite } from "@/app/dashboard/actions";
import { PageHeader } from "@/components/dashboard/page-header";
import { PlanLimit } from "@/components/dashboard/plan-limit";
import { SiteForm } from "@/components/dashboard/site-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getWorkspacePlan } from "@/lib/dal/billing";
import { getWorkspaceSites } from "@/lib/dal/sites";
import { can, getActiveWorkspace, getWorkspaceName } from "@/lib/dal/workspaces";

export const metadata: Metadata = {
  title: "Add website",
};

const steps = [
  { icon: Globe, title: "Add your website", text: "Name it and enter its domain." },
  { icon: Code2, title: "Install the snippet", text: "One script tag in your site's <head>." },
  { icon: LineChart, title: "See your traffic", text: "Page views appear within seconds." },
];

export default async function NewSitePage() {
  const workspace = await getActiveWorkspace();
  const workspaceName = await getWorkspaceName(workspace);

  if (!can(workspace, "sites:manage")) {
    return (
      <Empty className="my-auto rounded-3xl border bg-card/60 py-16 shadow-card backdrop-blur-sm">
        <EmptyHeader>
          <EmptyMedia className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
            <Lock className="size-7" />
          </EmptyMedia>
          <EmptyTitle className="font-heading text-2xl font-bold">
            Only owners and admins can add websites
          </EmptyTitle>
          <EmptyDescription className="text-base">
            You&apos;re a member of {workspaceName}, so you can view its websites
            and analytics. Ask the workspace&apos;s owner or an admin to add a
            website or to make you an admin.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard" />}>
            Back to dashboard
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  // The plan's limit is enforced by createSite; this only explains it.
  const [{ plan, websiteLimit }, sites] = await Promise.all([
    getWorkspacePlan(workspace),
    getWorkspaceSites(),
  ]);
  if (sites.length >= websiteLimit) {
    return (
      <PlanLimit
        plan={plan}
        used={sites.length}
        limit={websiteLimit}
        isOwner={can(workspace, "billing:manage")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Add a website"
        description={
          workspace.kind === "personal"
            ? "Each website gets its own tracking ID and its own, separate analytics. It's added to your personal workspace."
            : `Each website gets its own tracking ID and its own, separate analytics. It's added to ${workspaceName}, so every member can see it.`
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Website details</CardTitle>
            <CardDescription>You can change these later in settings.</CardDescription>
          </CardHeader>
          <CardContent>
            <SiteForm
              action={createSite}
              submitLabel="Add website"
              pendingLabel="Adding…"
              sendTimezone
            />
          </CardContent>
        </Card>
        <ol className="flex flex-col gap-3 lg:col-span-2">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <li
              key={title}
              className="flex items-start gap-4 rounded-xl bg-card/60 p-4 ring-1 ring-foreground/8 backdrop-blur-sm"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-[inset_0_1px_0_oklch(1_0_0/0.18)] ring-1 ring-primary/15">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="font-heading font-semibold">
                  <span className="text-muted-foreground">{index + 1}.</span> {title}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
