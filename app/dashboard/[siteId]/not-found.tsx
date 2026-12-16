import Link from "next/link";
import { SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

// Shown for unknown site IDs and for sites that belong to someone else
// (the two are deliberately indistinguishable).
export default function SiteNotFound() {
  return (
    <Empty className="my-auto rounded-3xl border bg-card/60 py-16 backdrop-blur-sm">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 rounded-2xl">
          <SearchX className="size-6" />
        </EmptyMedia>
        <EmptyTitle className="font-heading text-xl font-bold">
          Website not found
        </EmptyTitle>
        <EmptyDescription>
          This website doesn&apos;t exist, or it isn&apos;t in this workspace. Use the workspace switcher to see websites in your other workspaces.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button nativeButton={false} render={<Link href="/dashboard" />}>
          Back to dashboard
        </Button>
      </EmptyContent>
    </Empty>
  );
}
