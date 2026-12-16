"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useOrganization, useOrganizationList, useUser } from "@clerk/nextjs";
import { Check, ChevronsUpDown, Mail, Plus, User, Users } from "lucide-react";

import { declineInvitation } from "@/app/dashboard/workspace-actions";
import { SiteAvatar } from "@/components/dashboard/site-avatar";
import { CreateWorkspaceDialog } from "@/components/dashboard/workspace/create-workspace-dialog";
import { useSwitchWorkspace } from "@/components/dashboard/workspace/use-switch-workspace";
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
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

const subscribe = () => () => {};

const ROLE_LABELS: Record<string, string> = { "org:admin": "Admin", "org:member": "Member" };

// The role to show: Owner comes from the organization's public metadata,
// which only the server sets. Display only; the server decides access.
function roleLabel(
  organization: { publicMetadata: Record<string, unknown> | null },
  role: string | undefined,
  userId: string,
) {
  if (organization.publicMetadata?.ownerUserId === userId) return "Owner";
  return ROLE_LABELS[role ?? ""] ?? "Member";
}

// Switches between the personal workspace and the user's organizations, and
// lists invitations waiting for them (accept or decline). Reads Clerk's
// client state, so like UserMenu it renders only after hydration.
export function WorkspaceSwitcher() {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const { user, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const { userMemberships, userInvitations, isLoaded: listLoaded } = useOrganizationList({
    userMemberships: { infinite: true, pageSize: 50, keepPreviousData: true },
    userInvitations: { infinite: true, pageSize: 20, keepPreviousData: true },
  });
  const { switchTo: activate, pending } = useSwitchWorkspace();
  const switchTo = (organizationId: string | null) =>
    activate(organizationId).catch(() =>
      toast.add({ title: "Couldn't switch workspaces. Please try again.", type: "error" }),
    );
  const [creating, setCreating] = useState(false);
  const [responding, startResponding] = useTransition();

  if (!hydrated || !userLoaded || !orgLoaded || !listLoaded || !user) {
    return (
      <div className="flex h-12 items-center gap-2 px-2" aria-busy aria-label="Loading workspaces">
        <Skeleton className="size-8 rounded-lg" />
        <div className="flex flex-1 flex-col gap-1.5 group-data-[collapsible=icon]:hidden">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3 w-16" />
        </div>
      </div>
    );
  }

  const memberships = userMemberships.data ?? [];
  const invitations = (userInvitations.data ?? []).filter(
    (invitation) => invitation.status === "pending",
  );
  const activeMembership = memberships.find(
    (membership) => membership.organization.id === organization?.id,
  );
  const currentName = organization?.name ?? "Personal";
  const currentDetail = organization
    ? `Organization · ${roleLabel(organization, activeMembership?.role, user.id)}`
    : "Personal workspace";

  const accept = (invitation: (typeof invitations)[number]) =>
    startResponding(async () => {
      try {
        await invitation.accept();
        await Promise.all([userInvitations.revalidate?.(), userMemberships.revalidate?.()]);
        await activate(invitation.publicOrganizationData.id);
        toast.add({
          title: `You joined ${invitation.publicOrganizationData.name}`,
          type: "success",
        });
      } catch {
        toast.add({ title: "Couldn't accept the invitation", type: "error" });
      }
    });

  const decline = (invitationId: string) =>
    startResponding(async () => {
      const result = await declineInvitation(invitationId);
      if (result.ok) {
        await userInvitations.revalidate?.();
        toast.add({ title: "Invitation declined" });
      } else {
        toast.add({ title: result.error, type: "error" });
      }
    });

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  tooltip={`Workspace: ${currentName}`}
                  className="bg-card/70 ring-1 ring-foreground/8 data-popup-open:bg-sidebar-accent"
                />
              }
            >
              <WorkspaceAvatar name={currentName} personal={!organization} imageUrl={user.imageUrl} />
              <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                <span className="truncate font-heading text-sm font-semibold">{currentName}</span>
                <span className="truncate text-xs text-muted-foreground">{currentDetail}</span>
              </span>
              {pending ? (
                <Spinner className="ml-auto" />
              ) : invitations.length > 0 ? (
                <span className="ml-auto flex size-5 items-center justify-center rounded-full bg-primary text-[0.6875rem] font-semibold text-primary-foreground">
                  {invitations.length}
                </span>
              ) : (
                <ChevronsUpDown className="ml-auto text-muted-foreground" />
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
                <DropdownMenuItem
                  className="gap-2.5 py-1.5"
                  onClick={() => organization && switchTo(null)}
                >
                  <WorkspaceAvatar name="Personal" personal imageUrl={user.imageUrl} small />
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate font-medium">Personal</span>
                    <span className="truncate text-xs text-muted-foreground">
                      Only you
                    </span>
                  </span>
                  {!organization && <Check className="text-primary" />}
                </DropdownMenuItem>
                {memberships.map((membership) => (
                  <DropdownMenuItem
                    key={membership.id}
                    className="gap-2.5 py-1.5"
                    onClick={() =>
                      membership.organization.id !== organization?.id &&
                      switchTo(membership.organization.id)
                    }
                  >
                    <WorkspaceAvatar name={membership.organization.name} small />
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="truncate font-medium">
                        {membership.organization.name}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {roleLabel(membership.organization, membership.role, user.id)}
                      </span>
                    </span>
                    {membership.organization.id === organization?.id && (
                      <Check className="text-primary" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>

              {invitations.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Invitations</DropdownMenuLabel>
                    {invitations.map((invitation) => (
                      <div
                        key={invitation.id}
                        className="flex flex-col gap-2 rounded-md px-1.5 py-1.5 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
                            <Mail className="size-3.5" />
                          </span>
                          <span className="flex min-w-0 flex-col leading-tight">
                            <span className="truncate font-medium">
                              {invitation.publicOrganizationData.name}
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              Invited as {ROLE_LABELS[invitation.role] ?? "Member"}
                            </span>
                          </span>
                        </div>
                        <div className="flex gap-2 pl-8.5">
                          <Button
                            size="sm"
                            className="h-7"
                            disabled={responding || pending}
                            onClick={() => accept(invitation)}
                          >
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7"
                            disabled={responding || pending}
                            onClick={() => decline(invitation.id)}
                          >
                            Decline
                          </Button>
                        </div>
                      </div>
                    ))}
                  </DropdownMenuGroup>
                </>
              )}

              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                {organization && (
                  <DropdownMenuItem render={<Link href="/dashboard/members" />}>
                    <Users />
                    Members and settings
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setCreating(true)}>
                  <Plus />
                  Create workspace
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <CreateWorkspaceDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={async (orgId) => {
          await userMemberships.revalidate?.();
          await activate(orgId);
        }}
      />
    </>
  );
}

// The user's own picture for the personal workspace; a letter otherwise.
function WorkspaceAvatar({
  name,
  personal,
  imageUrl,
  small,
}: {
  name: string;
  personal?: boolean;
  imageUrl?: string;
  small?: boolean;
}) {
  const size = small ? "size-6" : "size-8";
  if (personal && imageUrl) {
    return (
      <span
        aria-hidden
        className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-secondary-foreground`}
      >
        {/* Clerk's avatar URL; a plain img avoids configuring next/image hosts. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="" className="size-full object-cover" />
      </span>
    );
  }
  return personal ? (
    <span
      aria-hidden
      className={`${size} flex shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground`}
    >
      <User className="size-4" />
    </span>
  ) : (
    <SiteAvatar name={name} className={small ? "size-6 text-xs" : "size-8"} />
  );
}
