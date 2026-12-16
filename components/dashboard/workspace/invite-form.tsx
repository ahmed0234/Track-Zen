"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";

import { inviteMember, type InviteFormState } from "@/app/dashboard/workspace-actions";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";

const initial: InviteFormState = { status: "idle", values: { email: "", role: "member" } };

// Invites someone by email. Only the owner can invite admins; admins invite
// members (the server checks both).
export function InviteForm({ canInviteAdmins }: { canInviteAdmins: boolean }) {
  const [state, action, pending] = useActionState(inviteMember, initial);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field data-invalid={state.emailError ? true : undefined}>
        <FieldLabel htmlFor="invite-email">Email address</FieldLabel>
        <Input
          // Reset to empty after each successful invitation.
          key={state.status === "success" ? state.message : "form"}
          id="invite-email"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="name@company.com"
          defaultValue={state.values.email}
          aria-invalid={state.emailError ? true : undefined}
          required
        />
        {state.emailError && <FieldError>{state.emailError}</FieldError>}
      </Field>
      {canInviteAdmins ? (
        <Field>
          <FieldLabel htmlFor="invite-role">Role</FieldLabel>
          <NativeSelect id="invite-role" name="role" defaultValue={state.values.role}>
            <NativeSelectOption value="member">Member: views websites and analytics</NativeSelectOption>
            <NativeSelectOption value="admin">Admin: also manages websites and people</NativeSelectOption>
          </NativeSelect>
        </Field>
      ) : (
        <input type="hidden" name="role" value="member" />
      )}
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={
            state.status === "error" ? "text-sm text-destructive" : "text-sm text-success"
          }
        >
          {state.message}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={pending} className="self-start">
          {pending ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" />}
          Send invitation
        </Button>
        <FieldDescription>
          They get an email with a link that works for 7 days. New users sign
          up with that address; existing users sign in.
        </FieldDescription>
      </div>
    </form>
  );
}
