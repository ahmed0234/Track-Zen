"use client";

import { useSyncExternalStore } from "react";
import { UserButton } from "@clerk/nextjs";

const subscribe = () => () => {};

// Clerk's <UserButton> renders nothing until clerk-js has loaded, which never
// happens on the server. In the browser, clerk-js can finish loading before
// React hydrates this part of the page (for example while dashboard sections
// are still streaming), and then the first client render would not match the
// server HTML. Showing the button only after hydration keeps both renders the
// same; the fixed-size box keeps the header from shifting when it appears.
export function UserMenu() {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  return (
    <div className="flex size-8 items-center justify-center">
      {hydrated && <UserButton />}
    </div>
  );
}
