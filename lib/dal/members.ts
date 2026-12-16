import "server-only";

import { io } from "next/cache";

import { getClerk } from "@/lib/clerk";
import { roleFor, type ActiveWorkspace, type WorkspaceRole } from "@/lib/dal/workspaces";

// Members and invitations of the active organization workspace, read from
// Clerk (the source of truth for memberships). Not cached: the members page
// must show changes at once, and it is small (Clerk's free plan allows up to
// 20 members per organization).

export type Member = {
  userId: string;
  name: string;
  email: string;
  imageUrl: string;
  role: WorkspaceRole;
  joinedAt: number;
};

export type Invitation = {
  id: string;
  email: string;
  role: "admin" | "member";
  expired: boolean;
  createdAt: number;
  expiresAt: number;
};

export type MembersData = {
  members: Member[];
  invitations: Invitation[];
  // Clerk's membership limit for the organization, counting pending
  // invitations. 0 means unlimited.
  maxMembers: number;
};

const PAGE = 100;

export async function getMembersData(workspace: ActiveWorkspace): Promise<MembersData> {
  if (!workspace.orgId) return { members: [], invitations: [], maxMembers: 0 };
  const organizationId = workspace.orgId;
  const clerk = getClerk();

  const [organization, memberships, invitations] = await Promise.all([
    clerk.organizations.getOrganization({ organizationId }),
    clerk.organizations.getOrganizationMembershipList({
      organizationId,
      limit: PAGE,
      orderBy: "created_at",
    }),
    clerk.organizations.getOrganizationInvitationList({
      organizationId,
      status: ["pending", "expired"],
      limit: PAGE,
    }),
  ]);
  // Expiry is checked against the clock too: Clerk may report an invitation
  // as pending until it is next used.
  await io();
  const now = Date.now();

  return {
    maxMembers: organization.maxAllowedMemberships,
    members: memberships.data.map((membership) => {
      const user = membership.publicUserData;
      const userId = user?.userId ?? "";
      const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
      return {
        userId,
        name: name || user?.identifier || "Unknown user",
        email: user?.identifier ?? "",
        imageUrl: user?.imageUrl ?? "",
        role: roleFor(workspace.ownerUserId, userId, membership.role),
        joinedAt: membership.createdAt,
      };
    }),
    invitations: invitations.data
      .map((invitation) => ({
        id: invitation.id,
        email: invitation.emailAddress,
        role: invitation.role === "org:admin" ? ("admin" as const) : ("member" as const),
        expired: invitation.status === "expired" || invitation.expiresAt < now,
        createdAt: invitation.createdAt,
        expiresAt: invitation.expiresAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt),
  };
}
