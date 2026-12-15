import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";

import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { authRoutes } from "@/lib/auth-routes";

export function SiteHeader() {
  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <Link href="/" className="flex items-center gap-2.5">
        <Image
          src="/Crimson Orbital Analytics Emblem Logo.png"
          alt="TrackZen logo"
          width={32}
          height={32}
          loading="eager"
          className="size-8 shrink-0 rounded-md object-cover"
        />
        <span className="font-heading text-lg font-semibold leading-none tracking-tight">
          TrackZen
        </span>
      </Link>
      <div className="flex items-center gap-2">
        {/* <Show> reads the session from the request, so under Cache
            Components it must sit inside <Suspense>. The rest of the header
            stays in the static shell. The fallback reserves the space. */}
        <Suspense fallback={<div className="h-8 w-40" aria-hidden />}>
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
            <Button nativeButton={false} render={<Link href={authRoutes.signUp} />}>
              Sign up
            </Button>
          </Show>
          <Show when="signed-in">
            <Button
              variant="ghost"
              nativeButton={false}
              render={<Link href="/dashboard" />}
            >
              Dashboard
            </Button>
            <UserButton />
          </Show>
        </Suspense>
        <ModeToggle />
      </div>
    </header>
  );
}
