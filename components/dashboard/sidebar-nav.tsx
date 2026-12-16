"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, MousePointerClick, Plus, Settings2 } from "lucide-react";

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

// Reads the URL, so the layout renders it inside <Suspense> (Cache
// Components can't prerender URL data for dynamic routes).
export function SidebarNav() {
  const pathname = usePathname();
  const siteId = siteIdFromPath(pathname);
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);

  const siteItems = siteId
    ? [
        { href: `/dashboard/${siteId}`, label: "Overview", icon: LayoutDashboard },
        {
          href: `/dashboard/${siteId}/conversions`,
          label: "Conversions",
          icon: MousePointerClick,
        },
        { href: `/dashboard/${siteId}/settings`, label: "Settings", icon: Settings2 },
      ]
    : [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }];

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
      <SidebarGroup>
        <SidebarGroupLabel>Manage</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={pathname === "/dashboard/new"}
                tooltip="Add website"
                render={<Link href="/dashboard/new" onClick={close} />}
              >
                <Plus />
                <span>Add website</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </>
  );
}
