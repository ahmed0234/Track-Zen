import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Globe, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getMySites } from "@/lib/dal/sites";

export const metadata: Metadata = {
  title: "Dashboard",
};

// Entry point after sign-in: opens the first website, or onboarding for a new
// account. Protected through getMySites (auth.protect); the loading.tsx next
// to it provides the Suspense boundary Cache Components needs.
export default async function DashboardPage() {
  const sites = await getMySites();
  if (sites.length > 0) redirect(`/dashboard/${sites[0].id}`);

  return (
    <Empty className="my-auto rounded-3xl border bg-card/60 py-16 shadow-card backdrop-blur-sm">
      <EmptyHeader>
        <EmptyMedia className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-chart-3 text-primary-foreground shadow-card">
          <Globe className="size-7" />
        </EmptyMedia>
        <EmptyTitle className="font-heading text-2xl font-bold">
          Add your first website
        </EmptyTitle>
        <EmptyDescription className="text-base">
          Register a website to get its tracking snippet. Once it&apos;s
          installed, visitors and page views show up here automatically.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          size="lg"
          className="h-11 px-5 text-base"
          nativeButton={false}
          render={<Link href="/dashboard/new" />}
        >
          <Plus data-icon="inline-start" />
          Add website
        </Button>
      </EmptyContent>
    </Empty>
  );
}
