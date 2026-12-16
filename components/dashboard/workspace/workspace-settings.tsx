"use client";

import { useActionState, useState, useTransition } from "react";
import { useOrganizationList } from "@clerk/nextjs";
import { LogOut, Plus, Trash2 } from "lucide-react";

import {
  deleteWorkspace,
  leaveWorkspace,
  renameWorkspace,
  type RenameState,
} from "@/app/dashboard/workspace-actions";
import { CreateWorkspaceDialog } from "@/components/dashboard/workspace/create-workspace-dialog";
import { useSwitchWorkspace } from "@/components/dashboard/workspace/use-switch-workspace";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

export function RenameWorkspaceForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(renameWorkspace, {
    status: "idle",
    name,
  } satisfies RenameState);

  return (
    <form action={action} className="flex flex-col gap-3">
      <Field data-invalid={state.status === "error" ? true : undefined}>
        <FieldLabel htmlFor="workspace-rename">Workspace name</FieldLabel>
        <div className="flex gap-2">
          <Input
            id="workspace-rename"
            name="name"
            defaultValue={state.name}
            maxLength={60}
            autoComplete="off"
            required
          />
          <Button type="submit" variant="outline" disabled={pending}>
            {pending && <Spinner data-icon="inline-start" />}
            Save
          </Button>
        </div>
      </Field>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={state.status === "error" ? "text-sm text-destructive" : "text-sm text-success"}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

// Leaves the workspace, then switches to the personal one.
export function LeaveWorkspaceButton({ name }: { name: string }) {
  const [pending, startTransition] = useTransition();
  const { switchTo } = useSwitchWorkspace();

  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="outline" />}>
        <LogOut data-icon="inline-start" />
        Leave workspace
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            You lose access to its websites and analytics. Someone has to
            invite you again to come back.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await leaveWorkspace();
                if (!result.ok) {
                  toast.add({ title: result.error, type: "error" });
                  return;
                }
                await switchTo(null);
                toast.add({ title: `You left ${name}` });
              })
            }
          >
            {pending && <Spinner data-icon="inline-start" />}
            Leave
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Deleting removes the organization and every website in it, with all of
// their analytics, so the owner confirms by typing its name.
export function DeleteWorkspaceButton({ name }: { name: string }) {
  const [confirmation, setConfirmation] = useState("");
  const [pending, startTransition] = useTransition();
  const { switchTo } = useSwitchWorkspace();
  const confirmed = confirmation.trim() === name;

  return (
    <AlertDialog onOpenChange={(open) => !open && setConfirmation("")}>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <Trash2 data-icon="inline-start" />
        Delete workspace
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes the workspace, all of its websites and all
            of their analytics, and removes every member. Tracking snippets stop
            working. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field>
          <FieldLabel htmlFor="confirm-workspace">
            Type <span className="font-semibold">{name}</span> to confirm
          </FieldLabel>
          <Input
            id="confirm-workspace"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={!confirmed || pending}
            onClick={() =>
              startTransition(async () => {
                const result = await deleteWorkspace(confirmation);
                if (!result.ok) {
                  toast.add({ title: result.error, type: "error" });
                  return;
                }
                await switchTo(null);
                toast.add({ title: `${name} was deleted` });
              })
            }
          >
            {pending && <Spinner data-icon="inline-start" />}
            Delete permanently
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// For the personal workspace's Members page.
export function CreateWorkspaceButton() {
  const [open, setOpen] = useState(false);
  const { switchTo } = useSwitchWorkspace();
  const { userMemberships } = useOrganizationList({ userMemberships: true });

  return (
    <>
      <Button size="lg" className="h-11 px-5 text-base" onClick={() => setOpen(true)}>
        <Plus data-icon="inline-start" />
        Create workspace
      </Button>
      <CreateWorkspaceDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={async (orgId) => {
          await userMemberships.revalidate?.();
          await switchTo(orgId, "/dashboard/members");
        }}
      />
    </>
  );
}
