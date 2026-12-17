"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCard,
  LayoutDashboard,
  MousePointerClick,
  Plus,
  Settings2,
  Split,
  Users,
} from "lucide-react";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

// The site in the current URL (/dashboard/<id>/…), if any.
export function siteIdFromPath(pathname: string): string | null {
  return pathname.match(/^\/dashboard\/([0-9a-f-]{36})(?:\/|$)/i)?.[1] ?? null;
}

// Taller, rounder items; the current page gets the signal as a bar on its
// left edge (the one bold accent in the sidebar).
const NAV_ITEM =
  "relative h-9 rounded-xl transition-colors data-active:font-semibold data-active:shadow-[inset_0_1px_0_oklch(1_0_0/0.08)] before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-signal before:opacity-0 before:transition-opacity data-active:before:opacity-100";

// Reads the URL, so the layout renders it inside <Suspense> (Cache
// Components can't prerender URL data for dynamic routes). Shows only what
// the user's role allows; the server enforces the same rules.
export function SidebarNav({
  canManageSites,
  organization,
}: {
  canManageSites: boolean;
  organization: boolean;
}) {
  const pathname = usePathname();
  const siteId = siteIdFromPath(pathname);
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);

  const siteItems = siteId
    ? [
        { href: `/dashboard/${siteId}`, label: "Overview", icon: LayoutDashboard },
        { href: `/dashboard/${siteId}/sources`, label: "Sources", icon: Split },
        {
          href: `/dashboard/${siteId}/conversions`,
          label: "Conversions",
          icon: MousePointerClick,
        },
        { href: `/dashboard/${siteId}/settings`, label: "Settings", icon: Settings2 },
      ]
    : [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }];

  const manageItems = [
    ...(canManageSites
      ? [{ href: "/dashboard/new", label: "Add website", icon: Plus }]
      : []),
    ...(organization
      ? [{ href: "/dashboard/members", label: "Members", icon: Users }]
      : []),
    // Everyone sees the plan and its limits; only the owner changes it.
    { href: "/dashboard/billing", label: "Plan & billing", icon: CreditCard },
  ];

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>Website</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {siteItems.map(({ href, label, icon: Icon }) => (
              <SidebarMenuItem key={label}>
                <SidebarMenuButton
                  isActive={pathname === href}
                  tooltip={label}
                  className={NAV_ITEM}
                  render={<Link href={href} onClick={close} />}
                >
                  <Icon />
                  <span>{label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      {manageItems.length > 0 && (
        <SidebarGroup>
          <SidebarGroupLabel>{organization ? "Workspace" : "Manage"}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {manageItems.map(({ href, label, icon: Icon }) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton
                    isActive={pathname === href}
                    tooltip={label}
                    className={NAV_ITEM}
                    render={<Link href={href} onClick={close} />}
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
    </>
  );
}
