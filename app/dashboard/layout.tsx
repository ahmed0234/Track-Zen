import { Suspense } from "react";
import { unstable_rethrow } from "next/navigation";

import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { SiteSwitcher } from "@/components/dashboard/site-switcher";
import { ModeToggle } from "@/components/mode-toggle";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/toast";
import { UserMenu } from "@/components/user-menu";
import { getPausedSiteIds } from "@/lib/dal/billing";
import { getWorkspaceSites } from "@/lib/dal/sites";
import { can, getActiveWorkspace, getWorkspaceName } from "@/lib/dal/workspaces";

// App shell for every dashboard page. Everything here is static except the
// site switcher, which streams in once the active workspace's sites are
// loaded, and the workspace switcher, which renders in the browser.
export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-transparent">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border/60 bg-background/70 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-6 self-center!" />
          <Suspense fallback={<Skeleton className="h-10 w-48 rounded-lg" />}>
            <SiteSwitcherLoader />
          </Suspense>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ModeToggle />
            <UserMenu />
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </SidebarInset>
      <Toaster />
    </SidebarProvider>
  );
}

async function SiteSwitcherLoader() {
  const workspace = await getActiveWorkspace();
  const [sites, workspaceName, paused] = await Promise.all([
    getWorkspaceSites(),
    getWorkspaceName(workspace),
    // Only marks websites "paused" in the menu. The layout has no error
    // boundary of its own, so a failure here is logged instead of taking down
    // the dashboard shell; the page (inside app/dashboard/error.tsx) still
    // reports it.
    getPausedSiteIds().catch((error: unknown) => {
      unstable_rethrow(error);
      console.error("Couldn't read the plan for the site switcher", error);
      return new Set<string>();
    }),
  ]);
  return (
    <SiteSwitcher
      // Null for the personal workspace.
      workspaceName={workspace.orgId ? workspaceName : null}
      canAddSites={can(workspace, "sites:manage")}
      sites={sites.map(({ id, name, domain, trackPageviews, trackConversions }) => ({
        id,
        name,
        domain,
        // Off by its switches, or over the plan's website limit.
        trackingEnabled: (trackPageviews || trackConversions) && !paused.has(id),
      }))}
    />
  );
}
