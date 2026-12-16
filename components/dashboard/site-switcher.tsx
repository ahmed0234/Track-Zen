"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Check, ChevronsUpDown, Globe, Plus } from "lucide-react";

import { SiteAvatar } from "@/components/dashboard/site-avatar";
import { siteIdFromPath } from "@/components/dashboard/sidebar-nav";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type SwitcherSite = {
  id: string;
  name: string;
  domain: string;
  trackingEnabled: boolean;
};

// Switches between the active workspace's websites, staying on the same page
// (overview, conversions or settings) and keeping the selected date range.
export function SiteSwitcher({
  sites,
  workspaceName,
  canAddSites,
}: {
  sites: SwitcherSite[];
  workspaceName: string | null;
  canAddSites: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentId = siteIdFromPath(pathname);
  const current = sites.find((site) => site.id === currentId);
  // The sub-page after /dashboard/<id>: "", "/conversions" or "/settings".
  const subpage = currentId
    ? (pathname.match(/^\/dashboard\/[^/]+(\/(?:conversions|settings))?/)?.[1] ?? "")
    : "";
  const range = searchParams.get("range");

  const hrefFor = (id: string) =>
    subpage === "/settings"
      ? `/dashboard/${id}/settings`
      : `/dashboard/${id}${subpage}${range ? `?range=${encodeURIComponent(range)}` : ""}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            className="h-10 max-w-[min(18rem,60vw)] justify-start gap-2.5 bg-card/80 pr-2 pl-1.5"
          />
        }
      >
        {current ? (
          <SiteAvatar name={current.name} />
        ) : (
          <span className="flex size-7 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Globe />
          </span>
        )}
        <span className="flex min-w-0 flex-col items-start text-left leading-tight">
          <span className="w-full truncate text-sm font-semibold">
            {current?.name ?? "Select a website"}
          </span>
          {current && (
            <span className="w-full truncate font-sans text-xs font-normal text-muted-foreground">
              {current.domain}
            </span>
          )}
        </span>
        <ChevronsUpDown className="ml-auto text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">
            {workspaceName ? `${workspaceName} websites` : "Your websites"}
          </DropdownMenuLabel>
          {sites.length === 0 && (
            <p className="px-1.5 py-1 text-sm text-muted-foreground">No websites yet.</p>
          )}
          {sites.map((site) => (
            <DropdownMenuItem
              key={site.id}
              render={<Link href={hrefFor(site.id)} />}
              className="gap-2.5 py-1.5"
            >
              <SiteAvatar name={site.name} className="size-6 text-xs" />
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate font-medium">{site.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {site.domain}
                  {!site.trackingEnabled && " · paused"}
                </span>
              </span>
              {site.id === currentId && <Check className="text-primary" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {canAddSites && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem render={<Link href="/dashboard/new" />}>
                <Plus />
                Add website
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
