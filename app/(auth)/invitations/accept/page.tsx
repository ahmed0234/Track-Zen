import type { Metadata } from "next";
import { Suspense } from "react";

import { AcceptInvitation } from "@/components/dashboard/workspace/accept-invitation";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";

export const metadata: Metadata = {
  title: "Join workspace",
};

// Where Clerk sends people who open a workspace invitation link (the
// invitation's redirectUrl). Public: the invitee may not have an account yet.
// It reads the URL, so under Cache Components it sits inside <Suspense>.
export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={<Pending />}>
      <AcceptInvitation />
    </Suspense>
  );
}

function Pending() {
  return (
    <Card className="w-full max-w-md">
      <CardContent className="flex items-center justify-center gap-3 py-10 text-muted-foreground">
        <Spinner />
        Opening your invitation…
      </CardContent>
    </Card>
  );
}
