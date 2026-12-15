import { Suspense } from "react";
import Link from "next/link";
import { Show } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";

import { Brand } from "@/components/brand";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/user-menu";
import { authRoutes } from "@/lib/auth-routes";

// Header for the public pages (home and auth). The dashboard has its own
// app shell.
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Brand />
        <div className="flex items-center gap-2">
          {/* <Show> reads the session from the request, so under Cache
              Components it must sit inside <Suspense>. The rest of the header
              stays in the static shell. The fallback reserves the space. */}
          <Suspense fallback={<div className="h-8 w-32 sm:w-44" aria-hidden />}>
            <Show when="signed-out">
              {/* Plain links to the app's own auth pages. They work before
                  Clerk's JS loads, and carry no redirect_url, so users land on
                  authRoutes.afterAuth once signed in. */}
              <Button
                variant="ghost"
                nativeButton={false}
                render={<Link href={authRoutes.signIn} />}
              >
                Sign in
              </Button>
              <Button
                nativeButton={false}
                render={<Link href={authRoutes.signUp} />}
              >
                Get started
              </Button>
            </Show>
            <Show when="signed-in">
              <Button nativeButton={false} render={<Link href="/dashboard" />}>
                Dashboard
                <ArrowRight data-icon="inline-end" />
              </Button>
              <UserMenu />
            </Show>
          </Suspense>
          <ModeToggle />
        </div>
      </div>
    </header>
  );
}
