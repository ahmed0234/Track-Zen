"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";

import type { SiteFormState, SiteFormValues } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

type SiteFormAction = (
  state: SiteFormState,
  formData: FormData,
) => Promise<SiteFormState>;

// Create / edit form for a website. Validation runs on the server (the
// action); its field errors are shown inline and the values are kept.
export function SiteForm({
  action,
  defaultValues = { name: "", domain: "" },
  submitLabel,
  pendingLabel,
  sendTimezone = false,
}: {
  action: SiteFormAction;
  defaultValues?: SiteFormValues;
  submitLabel: string;
  pendingLabel: string;
  // New sites take the browser's time zone for their daily reports.
  sendTimezone?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {
    status: "idle",
    values: defaultValues,
  });

  useEffect(() => {
    if (state.status === "success" && state.message) {
      toast.add({ title: state.message, type: "success" });
    }
  }, [state]);

  return (
    <form
      action={(formData) => {
        if (sendTimezone) {
          formData.set(
            "timezone",
            Intl.DateTimeFormat().resolvedOptions().timeZone,
          );
        }
        formAction(formData);
      }}
      noValidate
    >
      <FieldGroup>
        <Field data-invalid={!!state.errors?.name || undefined}>
          <FieldLabel htmlFor="site-name">Website name</FieldLabel>
          <Input
            id="site-name"
            name="name"
            defaultValue={state.values.name}
            placeholder="My portfolio"
            maxLength={100}
            autoComplete="off"
            required
            aria-invalid={!!state.errors?.name || undefined}
            aria-describedby="site-name-hint"
          />
          {state.errors?.name ? (
            <FieldError>{state.errors.name}</FieldError>
          ) : (
            <FieldDescription id="site-name-hint">
              Shown in your dashboard. Only you can see it.
            </FieldDescription>
          )}
        </Field>
        <Field data-invalid={!!state.errors?.domain || undefined}>
          <FieldLabel htmlFor="site-domain">Domain</FieldLabel>
          <InputGroup>
            <InputGroupAddon>
              <InputGroupText>https://</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              id="site-domain"
              name="domain"
              defaultValue={state.values.domain}
              placeholder="example.com"
              inputMode="url"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              required
              aria-invalid={!!state.errors?.domain || undefined}
              aria-describedby="site-domain-hint"
            />
          </InputGroup>
          {state.errors?.domain ? (
            <FieldError>{state.errors.domain}</FieldError>
          ) : (
            <FieldDescription id="site-domain-hint">
              Page views from this domain and its subdomains are counted.
            </FieldDescription>
          )}
        </Field>
        {state.status === "error" && state.message && (
          <FieldError>
            {state.message}
            {state.upgrade && (
              <>
                {" "}
                <Link href="/dashboard/billing" className="font-medium underline underline-offset-4">
                  See plans
                </Link>
              </>
            )}
          </FieldError>
        )}
        <Field orientation="horizontal">
          <Button type="submit" disabled={pending} className="h-9 px-4">
            {pending && <Spinner data-icon="inline-start" />}
            {pending ? pendingLabel : submitLabel}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
