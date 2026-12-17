import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";

import { PageHeader } from "@/components/dashboard/page-header";
import { InviteForm } from "@/components/dashboard/workspace/invite-form";
import { InvitationActions, MemberActions } from "@/components/dashboard/workspace/member-actions";
import {
  CreateWorkspaceButton,
  DeleteWorkspaceButton,
  LeaveWorkspaceButton,
  RenameWorkspaceForm,
} from "@/components/dashboard/workspace/workspace-settings";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getWorkspacePlan } from "@/lib/dal/billing";
import { getMembersData, type Member } from "@/lib/dal/members";
import {
  can,
  getActiveWorkspace,
  getWorkspaceName,
  type ActiveWorkspace,
} from "@/lib/dal/workspaces";

export const metadata: Metadata = {
  title: "Members",
};

// The active organization workspace's members, invitations and settings.
// Every action shown is also checked by its Server Action.
export default function MembersPage() {
  return (
    <Suspense fallback={<MembersSkeleton />}>
      <Members />
    </Suspense>
  );
}

const ROLE_LABELS = { owner: "Owner", admin: "Admin", member: "Member" } as const;
const YOUR_ROLE = { owner: "the owner", admin: "an admin", member: "a member" } as const;

const formatDate = (timestamp: number) =>
  new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

async function Members() {
  const workspace = await getActiveWorkspace();
  if (workspace.kind === "personal") return <PersonalWorkspace />;

  const [name, data, { plan }] = await Promise.all([
    getWorkspaceName(workspace),
    getMembersData(workspace),
    getWorkspacePlan(workspace),
  ]);
  const canInvite = can(workspace, "members:invite");
  const isOwner = workspace.role === "owner";
  const pendingCount = data.invitations.filter((invitation) => !invitation.expired).length;
  // The plan's limit, or Clerk's organization limit if that is lower; both
  // count pending invitations.
  const maxPeople = data.maxMembers > 0 ? Math.min(data.maxMembers, plan.members) : plan.members;
  const atPlanLimit = data.members.length + pendingCount >= plan.members;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members"
        description={
          <>
            People in <span className="font-medium text-foreground">{name}</span>{" "}
            and what they can do. You&apos;re {YOUR_ROLE[workspace.role]}.
          </>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-semibold">
                Members{" "}
                <span className="font-normal text-muted-foreground">
                  {data.members.length}
                  {` of ${maxPeople}`}
                </span>
              </CardTitle>
              <CardDescription>
                Everyone here sees all of this workspace&apos;s websites and
                analytics.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="hidden sm:table-cell">Joined</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.members.map((member) => (
                    <MemberRow key={member.userId} member={member} workspace={workspace} />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {canInvite && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold">
                  Invitations{" "}
                  <span className="font-normal text-muted-foreground">{pendingCount} pending</span>
                </CardTitle>
                <CardDescription>
                  Invitations expire after 7 days. Resend sends a new link with
                  a new expiry date.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.invitations.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    No open invitations.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead className="hidden sm:table-cell">Status</TableHead>
                        <TableHead className="text-right">
                          <span className="sr-only">Actions</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.invitations.map((invitation) => (
                        <TableRow key={invitation.id}>
                          <TableCell className="max-w-56 truncate font-medium">
                            {invitation.email}
                          </TableCell>
                          <TableCell>{ROLE_LABELS[invitation.role]}</TableCell>
                          <TableCell className="hidden text-muted-foreground sm:table-cell">
                            {invitation.expired ? (
                              <Badge variant="outline">
                                Expired {formatDate(invitation.expiresAt)}
                              </Badge>
                            ) : (
                              <span>Pending · expires {formatDate(invitation.expiresAt)}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <InvitationActions
                              invitationId={invitation.id}
                              email={invitation.email}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {canInvite && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Invite people</CardTitle>
                <CardDescription>
                  {isOwner
                    ? "Members view websites and analytics. Admins also add and manage websites and invite people."
                    : "As an admin you can invite members. Only the owner can invite admins."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {atPlanLimit && (
                  <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                    {plan.id === "free"
                      ? "Inviting people to a team workspace needs a paid plan."
                      : `The ${plan.name} plan allows up to ${plan.members} people, counting pending invitations.`}{" "}
                    <Link href="/dashboard/billing" className="font-medium text-foreground underline underline-offset-4">
                      See plans
                    </Link>
                  </p>
                )}
                <InviteForm canInviteAdmins={can(workspace, "members:roles")} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Workspace</CardTitle>
              <CardDescription>
                Websites added here belong to the workspace, not to the person
                who added them.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              {can(workspace, "workspace:rename") && <RenameWorkspaceForm name={name} />}
              <RolesSummary />
              <div className="flex flex-wrap gap-2 border-t pt-5">
                {workspace.ownerUserId === workspace.userId ? (
                  <p className="text-sm text-muted-foreground">
                    As the owner, transfer ownership to another member (from
                    their row) before leaving.
                  </p>
                ) : (
                  <LeaveWorkspaceButton name={name} />
                )}
                {can(workspace, "workspace:delete") && <DeleteWorkspaceButton name={name} />}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function MemberRow({ member, workspace }: { member: Member; workspace: ActiveWorkspace }) {
  const isYou = member.userId === workspace.userId;
  const isOwner = member.role === "owner";
  const managedRole = member.role === "admin" ? "admin" : "member";
  // What the signed-in user may do to this member (the server checks again).
  const canChangeRole = !isYou && !isOwner && can(workspace, "members:roles");
  const canTransfer = !isYou && can(workspace, "workspace:transfer");
  const canRemove =
    !isYou &&
    !isOwner &&
    can(workspace, "members:remove") &&
    (member.role === "member" || workspace.role === "owner");

  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <Avatar>
            {member.imageUrl && <AvatarImage src={member.imageUrl} alt="" />}
            <AvatarFallback>{member.name.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-medium">
              {member.name}
              {isYou && <span className="font-normal text-muted-foreground"> (you)</span>}
            </span>
            {member.email && member.email !== member.name && (
              <span className="truncate text-xs text-muted-foreground">{member.email}</span>
            )}
          </span>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant={isOwner ? "default" : member.role === "admin" ? "secondary" : "outline"}>
          {ROLE_LABELS[member.role]}
        </Badge>
      </TableCell>
      <TableCell className="hidden text-muted-foreground sm:table-cell">
        {formatDate(member.joinedAt)}
      </TableCell>
      <TableCell>
        <MemberActions
          userId={member.userId}
          name={member.name}
          role={managedRole}
          canChangeRole={canChangeRole}
          canRemove={canRemove}
          canTransfer={canTransfer}
        />
      </TableCell>
    </TableRow>
  );
}

function RolesSummary() {
  const roles = [
    ["Owner", "Everything, including deleting the workspace and changing roles."],
    ["Admin", "Adds and manages websites, invites members, removes members."],
    ["Member", "Views websites and analytics."],
  ] as const;
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {roles.map(([role, text]) => (
        <div key={role} className="rounded-lg bg-muted/50 px-3 py-2">
          <dt className="font-medium">{role}</dt>
          <dd className="text-muted-foreground">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

function PersonalWorkspace() {
  return (
    <Empty className="my-auto rounded-3xl border bg-card/60 py-16 shadow-card backdrop-blur-sm">
      <EmptyHeader>
        <EmptyMedia className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-chart-3 text-primary-foreground shadow-card">
          <Users className="size-7" />
        </EmptyMedia>
        <EmptyTitle className="font-heading text-2xl font-bold">
          This is your personal workspace
        </EmptyTitle>
        <EmptyDescription className="text-base">
          Only you can see the websites here. To work with others, create a
          workspace and invite them by email. Your personal websites stay where
          they are.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <CreateWorkspaceButton />
      </EmptyContent>
    </Empty>
  );
}

function MembersSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading members">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-5 w-72" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Skeleton className="h-72 rounded-xl xl:col-span-2" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}
