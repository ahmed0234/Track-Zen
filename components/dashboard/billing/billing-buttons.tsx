"use client";

import { useEffect, useState, useTransition } from "react";
import { CheckCircle2, CreditCard, Loader2 } from "lucide-react";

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
  variant?: "default" | "outline";
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={variant}
      className="h-10 w-full"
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
      className="h-10"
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
      <Alert>
        <CheckCircle2 className="text-success" />
        <AlertTitle>You&apos;re on the {result.plan} plan</AlertTitle>
        <AlertDescription>
          Thanks for subscribing. Your new limits apply now, and Stripe emails
          your receipt.
        </AlertDescription>
      </Alert>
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
