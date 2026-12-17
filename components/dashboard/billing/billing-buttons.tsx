"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Check, CreditCard, Loader2 } from "lucide-react";

import {
  choosePlan,
  confirmCheckout,
  openBillingPortal,
  type CheckoutConfirmation,
} from "@/app/dashboard/billing-actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { PaidPlanId } from "@/lib/plans";

// The actions only return on failure; on success they redirect to Stripe.
// The button stays busy until the browser leaves.

export function ChoosePlanButton({
  plan,
  label,
  variant = "default",
}: {
  plan: PaidPlanId;
  label: string;
  // "signal": the violet-into-crimson upgrade button.
  variant?: "default" | "outline" | "signal";
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={variant === "signal" ? "default" : variant}
      className={
        variant === "signal"
          ? "h-10 w-full rounded-xl bg-signal text-white shadow-[inset_0_1px_0_oklch(1_0_0/0.25)] hover:brightness-110"
          : "h-10 w-full rounded-xl"
      }
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await choosePlan(plan);
          if (result && !result.ok) toast.add({ title: result.error, type: "error" });
        })
      }
    >
      {pending && <Spinner data-icon="inline-start" />}
      {label}
    </Button>
  );
}

export function ManageBillingButton({
  label = "Manage billing",
  variant = "outline",
}: {
  label?: string;
  variant?: "default" | "outline";
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={variant}
      className="h-10 rounded-xl"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await openBillingPortal();
          if (result && !result.ok) toast.add({ title: result.error, type: "error" });
        })
      }
    >
      {pending ? <Spinner data-icon="inline-start" /> : <CreditCard data-icon="inline-start" />}
      {label}
    </Button>
  );
}

// Shown on the page Stripe Checkout returns to. Asks the server to confirm
// the session with Stripe; a payment that is still processing is retried a
// few times (the webhook updates the plan either way).
const ATTEMPTS = 5;
const RETRY_MS = 2000;

export function CheckoutReturn({ sessionId }: { sessionId: string }) {
  const [result, setResult] = useState<CheckoutConfirmation | null>(null);

  useEffect(() => {
    // Confirming twice is harmless (development re-runs effects, and so does
    // <Activity> when the page is shown again); a hidden page stops.
    let cancelled = false;
    (async () => {
      for (let attempt = 1; attempt <= ATTEMPTS && !cancelled; attempt++) {
        const next = await confirmCheckout(sessionId);
        if (cancelled) return;
        if (next.status !== "pending" || attempt === ATTEMPTS) {
          setResult(next);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!result) {
    return (
      <Alert>
        <Loader2 className="animate-spin" />
        <AlertTitle>Confirming your payment…</AlertTitle>
        <AlertDescription>This takes a few seconds.</AlertDescription>
      </Alert>
    );
  }
  if (result.status === "active") {
    return (
      <div
        role="status"
        className="relative isolate overflow-hidden rounded-3xl bg-card px-6 py-10 text-center shadow-float ring-1 ring-foreground/8"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(28rem_14rem_at_50%_0%,var(--glow-1),transparent_70%),radial-gradient(22rem_12rem_at_50%_110%,var(--glow-4),transparent_70%)]"
        />
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-signal text-white shadow-float motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:duration-500">
          <Check className="size-8" strokeWidth={2.5} aria-hidden />
        </span>
        <h2 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">
          You&apos;re on the {result.plan} plan
        </h2>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          Your new limits apply now. Stripe has emailed your receipt.
        </p>
        <Button className="mt-6 h-10 rounded-xl px-5" nativeButton={false} render={<Link href="/dashboard" />}>
          Go to your dashboard
        </Button>
      </div>
    );
  }
  if (result.status === "pending") {
    return (
      <Alert>
        <Loader2 />
        <AlertTitle>Your payment is being processed</AlertTitle>
        <AlertDescription>
          Your plan updates as soon as Stripe confirms the payment. Reload this
          page in a minute.
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}
