"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { and, count, eq } from "drizzle-orm";
import { refresh, updateTag } from "next/cache";

import { sites, workspaces } from "@/db/schema";
import { appUrl } from "@/lib/app-url";
import { cancelWorkspaceSubscriptions } from "@/lib/billing/sync";
import { cacheTags } from "@/lib/cache-tags";
import { getClerk } from "@/lib/clerk";
import { getWorkspacePlan } from "@/lib/dal/billing";
import {
  can,
  ensureWorkspace,
  getActiveWorkspace,
  getFreshRole,
  getWorkspaceName,
  type ActiveWorkspace,
  type Permission,
  type WorkspaceRole,
} from "@/lib/dal/workspaces";
import { getDb } from "@/lib/db";
import { invitationEmail } from "@/lib/email/invitation";
import { sendEmail } from "@/lib/email/send";

// Workspace, member and invitation mutations. Server Actions are public HTTP
// endpoints, so each one authenticates, resolves the active workspace from
// the session (never from its arguments), and checks the permission with the
// user's role as Clerk reports it now, not as the session token last saw it.
// Organization IDs passed to Clerk always come from the session, so an
// invitation or member ID from another organization is simply not found.

type Failure = { ok: false; error: string };
export type ActionResult = { ok: true } | Failure;

const fail = (error: string): Failure => ({ ok: false, error });

// Invitations stay valid for a week; Clerk enforces the expiry.
const INVITATION_DAYS = 7;
// Organizations one user can own (Clerk's free plan counts active
// organizations against the app's monthly allowance).
const MAX_OWNED_WORKSPACES = 10;
const MAX_PENDING_INVITATIONS = 50;
// A resend replaces the link and sends another email; at most once a minute.
const RESEND_COOLDOWN_MS = 60_000;

const ROLE_KEYS = { admin: "org:admin", member: "org:member" } as const;
type InviteRole = keyof typeof ROLE_KEYS;
const isInviteRole = (value: unknown): value is InviteRole =>
  value === "admin" || value === "member";

const DENIED: Partial<Record<Permission, string>> = {
  "members:invite": "Only the workspace's owner and admins can invite people.",
  "members:remove": "Only the workspace's owner and admins can remove members.",
  "members:roles": "Only the workspace's owner can change roles.",
  "workspace:rename": "Only the workspace's owner and admins can rename it.",
  "workspace:delete": "Only the workspace's owner can delete it.",
  "workspace:transfer": "Only the workspace's owner can transfer ownership.",
};

type OrganizationContext = {
  workspace: ActiveWorkspace & { orgId: string };
  role: WorkspaceRole;
};

// The active organization workspace, if the user (still) has `permission`.
async function organizationContext(
  permission?: Permission,
): Promise<OrganizationContext | Failure> {
  const workspace = await getActiveWorkspace();
  if (!workspace.orgId) return fail("Switch to an organization workspace first.");
  const role = await getFreshRole(workspace);
  if (!role) return fail("You're no longer a member of this workspace.");
  if (permission && !can({ role }, permission)) {
    return fail(DENIED[permission] ?? "You don't have permission to do that.");
  }
  return { workspace: workspace as OrganizationContext["workspace"], role };
}

// Clerk's message for errors the user can act on (limits, invalid input);
// a generic one otherwise.
function clerkError(error: unknown, fallback: string): string {
  console.error(fallback, error);
  if (isClerkAPIResponseError(error) && error.status < 500) {
    const first = error.errors[0];
    return first?.longMessage ?? first?.message ?? fallback;
  }
  return fallback;
}

// A display name without line breaks or runs of spaces, for email subjects.
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

async function inviterName(): Promise<string> {
  const user = await currentUser();
  const name = oneLine(user?.fullName ?? "");
  return name || user?.primaryEmailAddress?.emailAddress || "A TrackZen user";
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The plan's member limit (lib/plans.ts), counting the owner and pending
// invitations, if one more person would exceed it. Clerk's own organization
// limit is checked separately.
async function memberLimitError(
  workspace: ActiveWorkspace,
  taken: number,
): Promise<string | null> {
  const { plan } = await getWorkspacePlan(workspace);
  if (taken < plan.members) return null;
  return plan.id === "free"
    ? "Inviting people to a team workspace needs a paid plan. Choose a plan on the Plan & billing page."
    : `The ${plan.name} plan allows up to ${plan.members} people, counting pending invitations. Upgrade on the Plan & billing page, or remove a member first.`;
}

// ---------------------------------------------------------------------------
// Workspaces

export type CreateWorkspaceResult = { ok: true; orgId: string } | Failure;

// Creates an organization with the user as its owner. The client then makes
// it the active workspace (Clerk's setActive).
export async function createWorkspace(name: string): Promise<CreateWorkspaceResult> {
  const { userId } = await auth.protect();
  const clean = typeof name === "string" ? oneLine(name) : "";
  if (!clean || clean.length > 60) return fail("Enter a name of up to 60 characters.");

  const [{ total }] = await getDb()
    .select({ total: count() })
    .from(workspaces)
    .where(and(eq(workspaces.ownerUserId, userId), eq(workspaces.kind, "organization")));
  if (total >= MAX_OWNED_WORKSPACES) {
    return fail(`You can own up to ${MAX_OWNED_WORKSPACES} workspaces.`);
  }

  const clerk = getClerk();
  let orgId: string;
  try {
    // The creator becomes an org:admin member (Clerk's creator role).
    const organization = await clerk.organizations.createOrganization({
      name: clean,
      createdBy: userId,
      // For display in the browser (the workspace switcher shows "Owner").
      // Authorization uses workspaces.owner_user_id, never this.
      publicMetadata: { ownerUserId: userId },
    });
    orgId = organization.id;
  } catch (error) {
    return fail(clerkError(error, "Couldn't create the workspace. Please try again."));
  }
  // Only the owner deletes a workspace, through TrackZen. Clerk would also
  // let any admin delete it from the browser, so turn that off.
  await clerk.organizations
    .updateOrganization(orgId, { adminDeleteEnabled: false })
    .catch((error) => console.error("Couldn't turn off admin delete", error));
  await ensureWorkspace({ kind: "organization", clerkId: orgId, ownerUserId: userId });
  return { ok: true, orgId };
}

export type RenameState = {
  status: "idle" | "error" | "success";
  message?: string;
  name: string;
};

export async function renameWorkspace(
  _previous: RenameState,
  formData: FormData,
): Promise<RenameState> {
  const name = oneLine(String(formData.get("name") ?? ""));
  if (!name || name.length > 60) {
    return { status: "error", message: "Enter a name of up to 60 characters.", name };
  }
  const context = await organizationContext("workspace:rename");
  if ("error" in context) return { status: "error", message: context.error, name };

  try {
    await getClerk().organizations.updateOrganization(context.workspace.orgId, { name });
  } catch (error) {
    return {
      status: "error",
      message: clerkError(error, "Couldn't rename the workspace. Please try again."),
      name,
    };
  }
  updateTag(cacheTags.workspace(context.workspace.orgId));
  return { status: "success", message: "Workspace renamed.", name };
}

// Deletes the organization in Clerk, then its websites and their analytics.
// The client switches to the personal workspace afterwards.
export async function deleteWorkspace(confirmName: string): Promise<ActionResult> {
  const context = await organizationContext("workspace:delete");
  if ("error" in context) return context;
  const { workspace } = context;
  const name = await getWorkspaceName(workspace);
  if (typeof confirmName !== "string" || oneLine(confirmName) !== name) {
    return fail("Type the workspace's name to confirm.");
  }

  // Stop Stripe charging for it first; if that fails, nothing is deleted.
  try {
    await cancelWorkspaceSubscriptions(workspace.id);
  } catch (error) {
    console.error("Couldn't cancel the workspace's subscription", error);
    return fail("Couldn't cancel this workspace's subscription. Please try again.");
  }

  try {
    await getClerk().organizations.deleteOrganization(workspace.orgId);
  } catch (error) {
    return fail(clerkError(error, "Couldn't delete the workspace. Please try again."));
  }
  await removeWorkspaceData(workspace.id);
  updateTag(cacheTags.workspace(workspace.orgId));
  return { ok: true };
}

// Deletes a workspace row; its sites and their events go with it (cascade).
async function removeWorkspaceData(workspaceId: string) {
  const deleted = await getDb()
    .select({ id: sites.id, trackingId: sites.trackingId })
    .from(sites)
    .where(eq(sites.workspaceId, workspaceId));
  await getDb().delete(workspaces).where(eq(workspaces.id, workspaceId));
  updateTag(cacheTags.workspaceSites(workspaceId));
  for (const site of deleted) {
    updateTag(cacheTags.site(site.id));
    updateTag(cacheTags.tracking(site.trackingId));
    updateTag(cacheTags.stats(site.id));
  }
}

// The owner can't leave: they transfer ownership or delete the workspace.
export async function leaveWorkspace(): Promise<ActionResult> {
  const context = await organizationContext();
  if ("error" in context) return context;
  const { workspace } = context;
  if (workspace.ownerUserId === workspace.userId) {
    return fail("Transfer ownership to another member before leaving, or delete the workspace.");
  }
  try {
    await getClerk().organizations.deleteOrganizationMembership({
      organizationId: workspace.orgId,
      userId: workspace.userId,
    });
  } catch (error) {
    return fail(clerkError(error, "Couldn't leave the workspace. Please try again."));
  }
  return { ok: true };
}

export async function transferOwnership(targetUserId: string): Promise<ActionResult> {
  const context = await organizationContext("workspace:transfer");
  if ("error" in context) return context;
  const { workspace } = context;
  if (typeof targetUserId !== "string" || targetUserId === workspace.userId) {
    return fail("Choose another member.");
  }
  const clerk = getClerk();
  const target = await membershipOf(workspace.orgId, targetUserId);
  if (!target) return fail("That person isn't a member of this workspace.");

  try {
    // The owner is always an admin in Clerk too.
    if (target.role !== ROLE_KEYS.admin) {
      await clerk.organizations.updateOrganizationMembership({
        organizationId: workspace.orgId,
        userId: targetUserId,
        role: ROLE_KEYS.admin,
      });
    }
  } catch (error) {
    return fail(clerkError(error, "Couldn't transfer ownership. Please try again."));
  }
  await getDb()
    .update(workspaces)
    .set({ ownerUserId: targetUserId })
    .where(eq(workspaces.id, workspace.id));
  await clerk.organizations
    .updateOrganizationMetadata(workspace.orgId, { publicMetadata: { ownerUserId: targetUserId } })
    .catch((error) => console.error("Couldn't update the owner shown in Clerk", error));
  updateTag(cacheTags.workspace(workspace.orgId));
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Members

async function membershipOf(organizationId: string, userId: string) {
  const { data } = await getClerk().organizations.getOrganizationMembershipList({
    organizationId,
    userId: [userId],
  });
  return data[0] ?? null;
}

// Owner only. The owner's own role can't change (they stay an admin).
export async function changeMemberRole(
  targetUserId: string,
  role: InviteRole,
): Promise<ActionResult> {
  const context = await organizationContext("members:roles");
  if ("error" in context) return context;
  const { workspace } = context;
  if (!isInviteRole(role) || typeof targetUserId !== "string") return fail("Invalid role.");
  if (targetUserId === workspace.userId || targetUserId === workspace.ownerUserId) {
    return fail("The owner's role can't be changed.");
  }
  if (!(await membershipOf(workspace.orgId, targetUserId))) {
    return fail("That person isn't a member of this workspace.");
  }
  try {
    await getClerk().organizations.updateOrganizationMembership({
      organizationId: workspace.orgId,
      userId: targetUserId,
      role: ROLE_KEYS[role],
    });
  } catch (error) {
    return fail(clerkError(error, "Couldn't change the role. Please try again."));
  }
  refresh();
  return { ok: true };
}

// The owner can remove anyone else; admins can remove members only.
export async function removeMember(targetUserId: string): Promise<ActionResult> {
  const context = await organizationContext("members:remove");
  if ("error" in context) return context;
  const { workspace, role } = context;
  if (typeof targetUserId !== "string" || targetUserId === workspace.userId) {
    return fail("Use Leave workspace to remove yourself.");
  }
  if (targetUserId === workspace.ownerUserId) return fail("The owner can't be removed.");
  const target = await membershipOf(workspace.orgId, targetUserId);
  if (!target) return fail("That person isn't a member of this workspace.");
  if (target.role === ROLE_KEYS.admin && role !== "owner") {
    return fail("Only the owner can remove admins.");
  }
  try {
    await getClerk().organizations.deleteOrganizationMembership({
      organizationId: workspace.orgId,
      userId: targetUserId,
    });
  } catch (error) {
    return fail(clerkError(error, "Couldn't remove the member. Please try again."));
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Invitations

export type InviteFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  emailError?: string;
  values: { email: string; role: InviteRole };
};

// Creates a Clerk invitation without Clerk's own email (notify: false) and
// sends TrackZen's through Resend. Clerk keeps the invitation's state
// (pending, accepted, revoked, expired) and the signed accept link.
export async function inviteMember(
  _previous: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const roleInput = formData.get("role");
  const role: InviteRole = isInviteRole(roleInput) ? roleInput : "member";
  const values = { email, role };
  const error = (message: string, emailError?: string): InviteFormState => ({
    status: "error",
    message,
    emailError,
    values,
  });

  if (!EMAIL.test(email) || email.length > 254) {
    return error("Check the email address.", "Enter a valid email address.");
  }
  const context = await organizationContext("members:invite");
  if ("error" in context) return error(context.error);
  if (role === "admin" && !can(context, "members:roles")) {
    return error("Only the workspace's owner can invite admins.");
  }
  const organizationId = context.workspace.orgId;
  const clerk = getClerk();

  try {
    const [members, pending, organization] = await Promise.all([
      clerk.organizations.getOrganizationMembershipList({
        organizationId,
        emailAddress: [email],
      }),
      clerk.organizations.getOrganizationInvitationList({
        organizationId,
        status: ["pending"],
        limit: 100,
      }),
      clerk.organizations.getOrganization({ organizationId, includeMembersCount: true }),
    ]);
    if (members.data.length > 0) {
      return error(`${email} is already a member of this workspace.`, "Already a member.");
    }

    const now = Date.now();
    const live = pending.data.filter((invitation) => invitation.expiresAt > now);
    const existing = pending.data.find(
      (invitation) => invitation.emailAddress.toLowerCase() === email,
    );
    if (existing && existing.expiresAt > now) {
      return error(
        `${email} already has a pending invitation. Use Resend in the list below to send it again.`,
        "Already invited.",
      );
    }
    if (live.length >= MAX_PENDING_INVITATIONS) {
      return error("Too many pending invitations. Revoke some before inviting more.");
    }
    const max = organization.maxAllowedMemberships;
    if (max > 0 && (organization.membersCount ?? 0) + live.length >= max) {
      return error(
        `This workspace can have up to ${max} members, counting pending invitations. Remove a member or revoke an invitation first.`,
      );
    }
    const planLimit = await memberLimitError(
      context.workspace,
      (organization.membersCount ?? 0) + live.length,
    );
    if (planLimit) return error(planLimit);
    // An expired invitation to the same address is replaced.
    if (existing) {
      await clerk.organizations.revokeOrganizationInvitation({
        organizationId,
        invitationId: existing.id,
      });
    }
  } catch (caught) {
    return error(clerkError(caught, "Couldn't send the invitation. Please try again."));
  }

  const sent = await createAndSend(context.workspace, email, role);
  if (!sent.ok) return error(sent.error);
  refresh();
  return {
    status: "success",
    message: `Invitation sent to ${email}.`,
    values: { email: "", role },
  };
}

// Creates the invitation and emails it. If the email can't be sent, the
// invitation is revoked, so no one holds a link nobody received.
async function createAndSend(
  workspace: OrganizationContext["workspace"],
  email: string,
  role: InviteRole,
): Promise<ActionResult> {
  const clerk = getClerk();
  let invitation;
  try {
    invitation = await clerk.organizations.createOrganizationInvitation({
      organizationId: workspace.orgId,
      emailAddress: email,
      role: ROLE_KEYS[role],
      expiresInDays: INVITATION_DAYS,
      // Where Clerk sends the invitee after checking the link; it adds the
      // ticket. The org ID lets the page switch to the workspace afterwards.
      redirectUrl: `${appUrl()}/invitations/accept?org=${encodeURIComponent(workspace.orgId)}`,
      // A Backend API option the SDK's types leave out: don't send Clerk's
      // own email; TrackZen sends its own through Resend.
      notify: false,
    } as Parameters<typeof clerk.organizations.createOrganizationInvitation>[0]);
  } catch (error) {
    return fail(clerkError(error, "Couldn't create the invitation. Please try again."));
  }

  const revoke = () =>
    clerk.organizations
      .revokeOrganizationInvitation({
        organizationId: workspace.orgId,
        invitationId: invitation.id,
      })
      .catch((error) => console.error("Couldn't revoke unsent invitation", error));

  if (!invitation.url) {
    console.error("Clerk returned an invitation without a URL", invitation.id);
    await revoke();
    return fail("Couldn't create the invitation link. Please try again.");
  }

  const [workspaceName, inviter] = await Promise.all([
    getWorkspaceName(workspace),
    inviterName(),
  ]);
  const message = invitationEmail({
    workspaceName: oneLine(workspaceName),
    inviterName: inviter,
    role,
    acceptUrl: invitation.url,
    expiresAt: new Date(invitation.expiresAt),
  });
  const { ok } = await sendEmail({
    to: email,
    ...message,
    idempotencyKey: `workspace-invitation/${invitation.id}`,
  });
  if (!ok) {
    await revoke();
    return fail("Couldn't send the invitation email. Please try again in a moment.");
  }
  return { ok: true };
}

// Sends a fresh link (and a new expiry) for a pending or expired invitation.
export async function resendInvitation(invitationId: string): Promise<ActionResult> {
  const context = await organizationContext("members:invite");
  if ("error" in context) return context;
  const organizationId = context.workspace.orgId;
  if (typeof invitationId !== "string") return fail("Invitation not found.");

  const clerk = getClerk();
  let invitation;
  try {
    // Looked up within the active organization only.
    invitation = await clerk.organizations.getOrganizationInvitation({
      organizationId,
      invitationId,
    });
  } catch {
    return fail("Invitation not found.");
  }
  if (invitation.status !== "pending" && invitation.status !== "expired") {
    return fail("This invitation was already accepted or revoked.");
  }
  const role: InviteRole = invitation.role === ROLE_KEYS.admin ? "admin" : "member";
  if (role === "admin" && !can(context, "members:roles")) {
    return fail("Only the workspace's owner can invite admins.");
  }
  const now = Date.now();
  if (invitation.status === "pending" && now - invitation.createdAt < RESEND_COOLDOWN_MS) {
    return fail("This invitation was just sent. Wait a minute before resending it.");
  }

  // A pending invitation already holds a place; an expired one takes a new one.
  if (invitation.status === "expired") {
    try {
      const [organization, pending] = await Promise.all([
        clerk.organizations.getOrganization({ organizationId, includeMembersCount: true }),
        clerk.organizations.getOrganizationInvitationList({
          organizationId,
          status: ["pending"],
          limit: 100,
        }),
      ]);
      const live = pending.data.filter((candidate) => candidate.expiresAt > now).length;
      const planLimit = await memberLimitError(
        context.workspace,
        (organization.membersCount ?? 0) + live,
      );
      if (planLimit) return fail(planLimit);
    } catch (error) {
      return fail(clerkError(error, "Couldn't resend the invitation. Please try again."));
    }
  }

  try {
    if (invitation.status === "pending") {
      await clerk.organizations.revokeOrganizationInvitation({ organizationId, invitationId });
    }
  } catch (error) {
    return fail(clerkError(error, "Couldn't resend the invitation. Please try again."));
  }
  const sent = await createAndSend(context.workspace, invitation.emailAddress, role);
  refresh();
  return sent;
}

export async function revokeInvitation(invitationId: string): Promise<ActionResult> {
  const context = await organizationContext("members:invite");
  if ("error" in context) return context;
  if (typeof invitationId !== "string") return fail("Invitation not found.");
  try {
    await getClerk().organizations.revokeOrganizationInvitation({
      organizationId: context.workspace.orgId,
      invitationId,
    });
  } catch (error) {
    return fail(clerkError(error, "Couldn't revoke the invitation. Please try again."));
  }
  refresh();
  return { ok: true };
}

// Declines an invitation addressed to the signed-in user. Clerk's browser API
// can accept invitations but not decline them, so the server revokes it after
// checking it is one of this user's own pending invitations.
export async function declineInvitation(invitationId: string): Promise<ActionResult> {
  const { userId } = await auth.protect();
  if (typeof invitationId !== "string") return fail("Invitation not found.");
  const clerk = getClerk();
  try {
    const { data } = await clerk.users.getOrganizationInvitationList({
      userId,
      status: "pending",
      limit: 100,
    });
    const invitation = data.find((candidate) => candidate.id === invitationId);
    if (!invitation) return fail("This invitation is no longer available.");
    await clerk.organizations.revokeOrganizationInvitation({
      organizationId: invitation.organizationId,
      invitationId,
    });
  } catch (error) {
    return fail(clerkError(error, "Couldn't decline the invitation. Please try again."));
  }
  return { ok: true };
}
