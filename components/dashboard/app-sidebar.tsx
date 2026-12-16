import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";

import { SidebarNav } from "@/components/dashboard/sidebar-nav";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";

// Static parts render into the prerendered shell; only the nav, which reads
// the URL, streams in.
export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 justify-center">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="TrackZen home"
              render={<Link href="/" />}
              className="hover:bg-transparent"
            >
              <Image
                src="/Crimson Orbital Analytics Emblem Logo.png"
                alt=""
                width={32}
                height={32}
                loading="eager"
                className="size-8! shrink-0 rounded-lg object-cover"
              />
              <span className="font-heading text-lg font-semibold tracking-tight">
                Track<span className="text-primary">Zen</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <Suspense
          fallback={
            <SidebarGroup>
              {/* Fixed widths: SidebarMenuSkeleton picks a random width,
                  which can't be part of a prerendered shell. */}
              <SidebarMenu>
                {["70%", "55%", "62%"].map((width) => (
                  <SidebarMenuItem key={width} className="flex h-8 items-center gap-2 px-2">
                    <Skeleton className="size-4 rounded-md" />
                    <Skeleton className="h-4" style={{ width }} />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          }
        >
          <SidebarNav />
        </Suspense>
      </SidebarContent>
      <SidebarFooter className="group-data-[collapsible=icon]:hidden">
        <div className="rounded-xl bg-linear-to-br from-primary/12 to-chart-3/10 p-4 ring-1 ring-primary/15">
          <p className="font-heading text-sm font-semibold">Traffic & conversions</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Visitors, pages and sources, plus the CTA clicks and form
            submissions they turn into, for every website.
          </p>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
