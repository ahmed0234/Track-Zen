import { Suspense } from "react";
import Link from "next/link";
import { Show } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { authRoutes } from "@/lib/auth-routes";

const BIG = "h-12 rounded-xl px-6 text-base font-semibold";

// The page's main action: create an account, or open the dashboard when
// already signed in. The static shell shows the sign-up button; the session
// check streams in (Cache Components) and swaps it for signed-in users.
export function PrimaryCta({ className }: { className?: string }) {
  const signUp = (
    <Button
      size="lg"
      nativeButton={false}
      render={<Link href={authRoutes.signUp} />}
      className={cn(BIG, "shadow-lg shadow-primary/25", className)}
    >
      Get started
      <ArrowRight data-icon="inline-end" />
    </Button>
  );
  return (
    <Suspense fallback={signUp}>
      <Show when="signed-out">{signUp}</Show>
      <Show when="signed-in">
        <Button
          size="lg"
          nativeButton={false}
          render={<Link href="/dashboard" />}
          className={cn(BIG, "shadow-lg shadow-primary/25", className)}
        >
          Open your dashboard
          <ArrowRight data-icon="inline-end" />
        </Button>
      </Show>
    </Suspense>
  );
}

export const secondaryCtaClass = cn(BIG, "bg-foreground/[0.04] backdrop-blur");
