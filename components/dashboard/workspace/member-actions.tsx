"use client";

import { useState, useTransition } from "react";
import { Crown, MoreHorizontal, RefreshCw, ShieldCheck, UserMinus, UserRound, X } from "lucide-react";

import {
  changeMemberRole,
  removeMember,
  resendInvitation,
  revokeInvitation,
  transferOwnership,
  type ActionResult,
} from "@/app/dashboard/workspace-actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

type Confirmation = {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  run: () => Promise<ActionResult>;
  success: string;
};

// Row menu for one member. The page passes only the actions the signed-in
// user may take on this member; the server checks them again.
export function MemberActions({
  userId,
  name,
  role,
  canChangeRole,
  canRemove,
  canTransfer,
}: {
  userId: string;
  name: string;
  role: "admin" | "member";
  canChangeRole: boolean;
  canRemove: boolean;
  canTransfer: boolean;
}) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [pending, startTransition] = useTransition();

  if (!canChangeRole && !canRemove && !canTransfer) return null;

  const run = (job: Confirmation) =>
    startTransition(async () => {
      const result = await job.run();
      if (result.ok) {
        toast.add({ title: job.success, type: "success" });
        setConfirmation(null);
      } else {
        toast.add({ title: result.error, type: "error" });
      }
    });

  const newRole = role === "admin" ? "member" : "admin";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={`Actions for ${name}`} />}
        >
          {pending ? <Spinner /> : <MoreHorizontal />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            {canChangeRole && (
              <DropdownMenuItem
                disabled={pending}
                onClick={() =>
                  run({
                    title: "",
                    description: "",
                    confirmLabel: "",
                    run: () => changeMemberRole(userId, newRole),
                    success: `${name} is now ${newRole === "admin" ? "an admin" : "a member"}`,
                  })
                }
              >
                {newRole === "admin" ? <ShieldCheck /> : <UserRound />}
                {newRole === "admin" ? "Make admin" : "Make member"}
              </DropdownMenuItem>
            )}
            {canTransfer && (
              <DropdownMenuItem
                onClick={() =>
                  setConfirmation({
                    title: `Make ${name} the owner?`,
                    description: `${name} becomes the workspace's owner and can delete it or change anyone's role. You stay an admin.`,
                    confirmLabel: "Transfer ownership",
                    run: () => transferOwnership(userId),
                    success: `${name} is now the owner`,
                  })
                }
              >
                <Crown />
                Transfer ownership
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          {canRemove && (
            <>
              {(canChangeRole || canTransfer) && <DropdownMenuSeparator />}
              <DropdownMenuItem
                variant="destructive"
                onClick={() =>
                  setConfirmation({
                    title: `Remove ${name}?`,
                    description: `${name} loses access to this workspace's websites and analytics at once. You can invite them again later.`,
                    confirmLabel: "Remove",
                    destructive: true,
                    run: () => removeMember(userId),
                    success: `${name} was removed`,
                  })
                }
              >
                <UserMinus />
                Remove from workspace
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        confirmation={confirmation}
        pending={pending}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => confirmation && run(confirmation)}
      />
    </>
  );
}

export function InvitationActions({ invitationId, email }: { invitationId: string; email: string }) {
  const [pending, startTransition] = useTransition();
  const [revoking, setRevoking] = useState(false);

  const run = (action: () => Promise<ActionResult>, success: string) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        toast.add({ title: success, type: "success" });
        setRevoking(false);
      } else {
        toast.add({ title: result.error, type: "error" });
      }
    });

  return (
    <div className="flex justify-end gap-1.5">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => run(() => resendInvitation(invitationId), `Invitation sent again to ${email}`)}
      >
        {pending ? <Spinner data-icon="inline-start" /> : <RefreshCw data-icon="inline-start" />}
        Resend
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => setRevoking(true)}
        aria-label={`Revoke invitation for ${email}`}
      >
        <X data-icon="inline-start" />
        Revoke
      </Button>
      <ConfirmDialog
        confirmation={
          revoking
            ? {
                title: `Revoke the invitation for ${email}?`,
                description: "The link in their email stops working. You can invite them again later.",
                confirmLabel: "Revoke invitation",
                destructive: true,
                run: () => revokeInvitation(invitationId),
                success: "Invitation revoked",
              }
            : null
        }
        pending={pending}
        onCancel={() => setRevoking(false)}
        onConfirm={() => run(() => revokeInvitation(invitationId), "Invitation revoked")}
      />
    </div>
  );
}

function ConfirmDialog({
  confirmation,
  pending,
  onCancel,
  onConfirm,
}: {
  confirmation: Confirmation | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={confirmation !== null} onOpenChange={(open) => !open && !pending && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirmation?.title}</AlertDialogTitle>
          <AlertDialogDescription>{confirmation?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant={confirmation?.destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending && <Spinner data-icon="inline-start" />}
            {confirmation?.confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
