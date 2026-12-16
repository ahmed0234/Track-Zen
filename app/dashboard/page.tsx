import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Globe, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getWorkspaceSites } from "@/lib/dal/sites";
import { can, getActiveWorkspace, getWorkspaceName } from "@/lib/dal/workspaces";

export const metadata: Metadata = {
  title: "Dashboard",
};

// Entry point after sign-in and after switching workspaces: opens the active
// workspace's first website, or onboarding when it has none. Protected
// through getActiveWorkspace (auth.protect); the loading.tsx next to it
// provides the Suspense boundary Cache Components needs.
export default async function DashboardPage() {
  const workspace = await getActiveWorkspace();
  const sites = await getWorkspaceSites();
  if (sites.length > 0) redirect(`/dashboard/${sites[0].id}`);

  if (!can(workspace, "sites:manage")) {
    const name = await getWorkspaceName(workspace);
    return (
      <Empty className="my-auto rounded-3xl border bg-card/60 py-16 shadow-card backdrop-blur-sm">
        <EmptyHeader>
          <EmptyMedia className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-chart-3 text-primary-foreground shadow-card">
            <Globe className="size-7" />
          </EmptyMedia>
          <EmptyTitle className="font-heading text-2xl font-bold">
            No websites in {name} yet
          </EmptyTitle>
          <EmptyDescription className="text-base">
            Websites the workspace&apos;s owner or admins add show up here, with
            all of their analytics.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Empty className="my-auto rounded-3xl border bg-card/60 py-16 shadow-card backdrop-blur-sm">
      <EmptyHeader>
        <EmptyMedia className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-chart-3 text-primary-foreground shadow-card">
          <Globe className="size-7" />
        </EmptyMedia>
        <EmptyTitle className="font-heading text-2xl font-bold">
          {workspace.kind === "personal"
            ? "Add your first website"
            : `Add ${await getWorkspaceName(workspace)}'s first website`}
        </EmptyTitle>
        <EmptyDescription className="text-base">
          Register a website to get its tracking snippet. Once it&apos;s
          installed, visitors and page views show up here automatically.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          size="lg"
          className="h-11 px-5 text-base"
          nativeButton={false}
          render={<Link href="/dashboard/new" />}
        >
          <Plus data-icon="inline-start" />
          Add website
        </Button>
      </EmptyContent>
    </Empty>
  );
}
