"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SignOutButton, useAuth, useOrganizationList } from "@clerk/nextjs";
import { MailX } from "lucide-react";

import { authRoutes } from "@/lib/auth-routes";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";

type View =
  | { kind: "working" }
  | { kind: "invalid" }
  | { kind: "other-account" }
  | { kind: "failed" };

// Clerk adds __clerk_ticket (the signed invitation token) and __clerk_status:
// sign_up for a new user, sign_in for an existing one, complete when nothing
// is left to do. TrackZen adds org, the workspace to open afterwards.
// - Signed out: Clerk's <SignUp /> or <SignIn /> page takes the ticket,
//   verifies the email address with it and adds the membership, then comes
//   back here (signed in, without the ticket).
// - Signed in: accept the matching pending invitation if there is one, make
//   the workspace active and open the dashboard.
export function AcceptInvitation() {
  const params = useSearchParams();
  const router = useRouter();
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { isLoaded: listLoaded, setActive, userMemberships, userInvitations } =
    useOrganizationList({
      userMemberships: { infinite: true, pageSize: 50 },
      userInvitations: { infinite: true, pageSize: 50 },
    });
  const [view, setView] = useState<View>({ kind: "working" });
  // One guard per phase. Next.js keeps this route mounted (<Activity>) while
  // the user signs in, so a single "started" flag would still be set when
  // they come back signed in.
  const redirectedFor = useRef<string | null>(null);
  const accepting = useRef(false);

  const ticket = params.get("__clerk_ticket");
  const status = params.get("__clerk_status");
  const orgParam = params.get("org");
  const orgId = orgParam && /^org_[A-Za-z0-9]+$/.test(orgParam) ? orgParam : null;
  const hasTicket = !!ticket && (status === "sign_up" || status === "sign_in");
  // Signed out without a usable ticket: nothing to do but explain.
  const invalidLink = authLoaded && !isSignedIn && !hasTicket;

  useEffect(() => {
    if (!authLoaded) return;

    if (!isSignedIn) {
      if (!hasTicket || !ticket || redirectedFor.current === ticket) return;
      redirectedFor.current = ticket;
      const back = `/invitations/accept${orgId ? `?org=${orgId}` : ""}`;
      const target = status === "sign_up" ? authRoutes.signUp : authRoutes.signIn;
      router.replace(
        `${target}?__clerk_ticket=${encodeURIComponent(ticket)}&redirect_url=${encodeURIComponent(back)}`,
      );
      return;
    }

    if (accepting.current) return;
    if (!listLoaded || userMemberships.isLoading || userInvitations.isLoading) return;
    accepting.current = true;

    void (async () => {
      try {
        let target = orgId;
        const isMember = (id: string | null) =>
          !!id && (userMemberships.data ?? []).some((m) => m.organization.id === id);

        if (!isMember(target)) {
          const invitation = (userInvitations.data ?? []).find(
            (candidate) =>
              candidate.status === "pending" &&
              (!target || candidate.publicOrganizationData.id === target),
          );
          if (!invitation) {
            setView({ kind: ticket ? "other-account" : "invalid" });
            return;
          }
          await invitation.accept();
          target = invitation.publicOrganizationData.id;
        }
        await setActive?.({ organization: target });
        // A full page load, so nothing from the previous workspace is reused.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/dashboard");
      } catch (error) {
        console.error(error);
        setView({ kind: "failed" });
      }
    })();
  }, [
    authLoaded,
    isSignedIn,
    hasTicket,
    listLoaded,
    ticket,
    status,
    orgId,
    router,
    setActive,
    userMemberships.data,
    userMemberships.isLoading,
    userInvitations.data,
    userInvitations.isLoading,
  ]);

  const shown: View = invalidLink ? { kind: "invalid" } : view;

  if (shown.kind === "working") {
    return (
      <Card className="w-full max-w-md">
        <CardContent className="flex items-center justify-center gap-3 py-10 text-muted-foreground">
          <Spinner />
          Opening your invitation…
        </CardContent>
      </Card>
    );
  }

  const content = {
    invalid: {
      title: "This invitation link doesn't work anymore",
      description:
        "It may have expired, been revoked or already been used. Ask the person who invited you to send a new invitation.",
    },
    "other-account": {
      title: "This invitation is for another account",
      description:
        "You're signed in with an email address the invitation wasn't sent to. Sign out, then open the link from the email again.",
    },
    failed: {
      title: "Couldn't open the invitation",
      description: "Something went wrong. Open the link from the email again in a moment.",
    },
  }[shown.kind];

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <span className="mb-2 flex size-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
          <MailX className="size-5" />
        </span>
        <CardTitle className="text-xl font-semibold">{content.title}</CardTitle>
        <CardDescription>{content.description}</CardDescription>
      </CardHeader>
      <CardFooter className="gap-2">
        {shown.kind === "other-account" ? (
          <SignOutButton redirectUrl={typeof window === "undefined" ? undefined : window.location.href}>
            <Button>Sign out</Button>
          </SignOutButton>
        ) : (
          <Button nativeButton={false} render={<Link href={isSignedIn ? "/dashboard" : authRoutes.signIn} />}>
            {isSignedIn ? "Go to dashboard" : "Sign in"}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
