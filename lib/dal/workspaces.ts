import "server-only";

import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";

import { workspaces, type Workspace } from "@/db/schema";
import { cacheTags } from "@/lib/cache-tags";
import { getClerk } from "@/lib/clerk";
import { getDb } from "@/lib/db";

// Workspaces: the signed-in user's personal workspace, or the Clerk
// organization that is active in their session. Every page, Server Action and
// Route Handler that touches websites resolves the workspace here, on the
// server, from the signed session. Nothing the browser sends can choose it.
//
// Roles. Clerk's free plan has two organization roles, org:admin and
// org:member. TrackZen adds the owner (workspaces.owner_user_id):
// - owner: everything, including billing, deleting the workspace,
//   transferring ownership and changing roles;
// - admin: manage websites, invite people, remove members, rename;
// - member: view websites and analytics.
// In a personal workspace the user is the owner.

export type WorkspaceRole = "owner" | "admin" | "member";

export type Permission =
  | "sites:manage"
  | "members:invite"
  | "members:remove"
  | "members:roles"
  | "workspace:rename"
  | "workspace:delete"
  | "workspace:transfer"
  | "billing:manage";

const GRANTS: Record<Permission, readonly WorkspaceRole[]> = {
  // Choosing, changing and cancelling the plan, and the billing portal.
  "billing:manage": ["owner"],
  "sites:manage": ["owner", "admin"],
  "members:invite": ["owner", "admin"],
  "members:remove": ["owner", "admin"],
  "members:roles": ["owner"],
  "workspace:rename": ["owner", "admin"],
  "workspace:delete": ["owner"],
  "workspace:transfer": ["owner"],
};

declare const resolved: unique symbol;

// The workspace resolved from the current session. Branded, so code that
// needs one can't be handed a workspace ID from a URL or form instead.
export type ActiveWorkspace = {
  readonly id: string;
  readonly kind: Workspace["kind"];
  // The Clerk organization ID; null for the personal workspace.
  readonly orgId: string | null;
  readonly userId: string;
  readonly role: WorkspaceRole;
  readonly ownerUserId: string | null;
  readonly [resolved]: true;
};

export function can(workspace: { role: WorkspaceRole }, permission: Permission) {
  return GRANTS[permission].includes(workspace.role);
}

// The TrackZen role for a user, from their Clerk organization role. An
// organization whose owner deleted their account has no owner: its admins act
// as owners.
export function roleFor(
  ownerUserId: string | null,
  userId: string,
  clerkRole: string | null | undefined,
): WorkspaceRole {
  if (ownerUserId === userId) return "owner";
  if (clerkRole === "org:admin") return ownerUserId ? "admin" : "owner";
  return "member";
}

// The active workspace. Redirects signed-out users to sign-in. Deduplicated
// per request (React cache), so the layout and the page share one lookup.
// The role comes from the session token, which Clerk refreshes every minute;
// mutations that manage people re-check it with Clerk (getFreshRole).
export const getActiveWorkspace = cache(async (): Promise<ActiveWorkspace> => {
  const { userId, orgId, orgRole } = await auth.protect();
  if (!orgId) {
    const row = await personalWorkspace(userId);
    return {
      id: row.id,
      kind: "personal",
      orgId: null,
      userId,
      role: "owner",
      ownerUserId: userId,
    } as ActiveWorkspace;
  }
  const row = await organizationWorkspace(orgId);
  return {
    id: row.id,
    kind: "organization",
    orgId,
    userId,
    role: roleFor(row.ownerUserId, userId, orgRole),
    ownerUserId: row.ownerUserId,
  } as ActiveWorkspace;
});

// The signed-in user's role in the active organization, asked from Clerk
// rather than taken from the session token, for actions where a role removed
// in the last minute must not count. Null when they are no longer a member.
export async function getFreshRole(
  workspace: ActiveWorkspace,
): Promise<WorkspaceRole | null> {
  if (!workspace.orgId) return "owner";
  const clerk = getClerk();
  const { data } = await clerk.organizations.getOrganizationMembershipList({
    organizationId: workspace.orgId,
    userId: [workspace.userId],
  });
  const membership = data[0];
  return membership
    ? roleFor(workspace.ownerUserId, workspace.userId, membership.role)
    : null;
}

// The workspace's display name: the organization's name, or "Personal".
export async function getWorkspaceName(workspace: ActiveWorkspace): Promise<string> {
  return workspace.orgId ? organizationName(workspace.orgId) : "Personal";
}

async function organizationName(orgId: string): Promise<string> {
  "use cache";
  cacheTag(cacheTags.workspace(orgId));
  cacheLife("hours");

  const clerk = getClerk();
  const organization = await clerk.organizations.getOrganization({
    organizationId: orgId,
  });
  return organization.name;
}

// Created on first use, so every user has one without a sign-up hook.
async function personalWorkspace(userId: string): Promise<Workspace> {
  "use cache";
  cacheTag(cacheTags.workspace(userId));
  cacheLife("days");

  return ensureWorkspace({ kind: "personal", clerkId: userId, ownerUserId: userId });
}

async function organizationWorkspace(orgId: string): Promise<Workspace> {
  "use cache";
  cacheTag(cacheTags.workspace(orgId));
  cacheLife("hours");

  const existing = await findWorkspace(orgId);
  if (existing) return existing;

  // An organization created outside TrackZen's own form (TrackZen's form
  // creates the row itself): its creator owns it. Organizations let admins
  // delete them through Clerk's browser API by default; TrackZen keeps that
  // to the owner, so turn it off.
  const clerk = getClerk();
  const organization = await clerk.organizations.getOrganization({
    organizationId: orgId,
  });
  if (organization.adminDeleteEnabled) {
    await clerk.organizations
      .updateOrganization(orgId, { adminDeleteEnabled: false })
      .catch((error) => console.error("Couldn't turn off admin delete", error));
  }
  // Shown as "Owner" in the browser; authorization uses the row.
  if (organization.createdBy && !organization.publicMetadata?.ownerUserId) {
    await clerk.organizations
      .updateOrganizationMetadata(orgId, {
        publicMetadata: { ownerUserId: organization.createdBy },
      })
      .catch((error) => console.error("Couldn't record the owner in Clerk", error));
  }
  return ensureWorkspace({
    kind: "organization",
    clerkId: orgId,
    ownerUserId: organization.createdBy ?? null,
  });
}

async function findWorkspace(clerkId: string): Promise<Workspace | undefined> {
  const [row] = await getDb()
    .select()
    .from(workspaces)
    .where(eq(workspaces.clerkId, clerkId))
    .limit(1);
  return row;
}

// Idempotent: concurrent first requests both end up with the same row.
export async function ensureWorkspace(
  values: typeof workspaces.$inferInsert,
): Promise<Workspace> {
  const existing = await findWorkspace(values.clerkId);
  if (existing) return existing;
  await getDb()
    .insert(workspaces)
    .values(values)
    .onConflictDoNothing({ target: workspaces.clerkId });
  const row = await findWorkspace(values.clerkId);
  if (!row) throw new Error(`Workspace ${values.clerkId} could not be created`);
  return row;
}
