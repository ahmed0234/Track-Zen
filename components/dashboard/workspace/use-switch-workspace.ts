"use client";

import { useTransition } from "react";
import { useOrganizationList } from "@clerk/nextjs";

// Makes a workspace active in the Clerk session (null = personal), then loads
// the dashboard again from the server. Every page reads the workspace from the
// session, so all of their data changes; a full page load (not a client-side
// navigation) also drops every page and prefetch the router kept from the
// previous workspace, such as /dashboard redirecting to its first website.
export function useSwitchWorkspace() {
  const { setActive } = useOrganizationList();
  const [pending, startTransition] = useTransition();

  const switchTo = (organizationId: string | null, then = "/dashboard") =>
    new Promise<void>((resolve, reject) => {
      startTransition(async () => {
        try {
          await setActive?.({ organization: organizationId });
          window.location.assign(then);
          resolve();
        } catch (error) {
          reject(error);
        }
      });
    });

  return { switchTo, pending };
}
