import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  ActionsCard,
  ConversionNotice,
  ConversionStatCards,
  ConversionsTrendCard,
  PlacementsCard,
  RecentConversionsCard,
  TopCtasCard,
  TopFormsCard,
} from "@/components/dashboard/conversions";
import {
  ListCardSkeleton,
  StatCardsSkeleton,
  TrafficCardSkeleton,
} from "@/components/dashboard/overview";
import { PageHeader } from "@/components/dashboard/page-header";
import { RangeSelect } from "@/components/dashboard/range-select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { parseRange } from "@/lib/analytics/ranges";
import { getMySite } from "@/lib/dal/sites";

export const metadata: Metadata = {
  title: "Conversions",
};

// Same structure as the overview: the page is synchronous, so the skeleton is
// part of the prerendered shell, and each section streams in on its own.
export default function SiteConversionsPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[siteId]/conversions">) {
  return (
    <Suspense fallback={<ConversionsSkeleton />}>
      <SiteConversions params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SiteConversions({
  params,
  searchParams,
}: Pick<PageProps<"/dashboard/[siteId]/conversions">, "params" | "searchParams">) {
  const { siteId } = await params;
  // Checks the session (redirects to sign-in) and ownership (404 otherwise).
  const site = await getMySite(siteId);
  if (!site) notFound();
  const range = parseRange((await searchParams).range);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Conversions"
        description={
          <span className="flex flex-wrap items-center gap-2">
            CTA clicks and form submissions on{" "}
            <span className="font-medium text-foreground">{site.domain}</span>
            {site.trackConversions ? (
              <Badge variant="secondary" className="gap-1.5 text-success">
                <span className="size-1.5 rounded-full bg-success" aria-hidden />
                Tracking active
              </Badge>
            ) : (
              <Badge variant="outline">Tracking off</Badge>
            )}
          </span>
        }
        actions={<RangeSelect value={range} />}
      />

      <Suspense fallback={null}>
        <ConversionNotice site={site} />
      </Suspense>

      <section
        aria-label="Key metrics"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        <Suspense fallback={<StatCardsSkeleton />}>
          <ConversionStatCards site={site} range={range} />
        </Suspense>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Suspense fallback={<TrafficCardSkeleton />}>
          <ConversionsTrendCard site={site} range={range} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton rows={4} />}>
          <PlacementsCard site={site} range={range} />
        </Suspense>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Suspense fallback={<ListCardSkeleton />}>
          <TopCtasCard site={site} range={range} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton />}>
          <TopFormsCard site={site} range={range} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton className="md:col-span-2 xl:col-span-1" />}>
          <div className="md:col-span-2 xl:col-span-1 [&>*]:h-full">
            <ActionsCard site={site} range={range} />
          </div>
        </Suspense>
      </div>

      <Suspense fallback={<ListCardSkeleton rows={6} />}>
        <RecentConversionsCard site={site} />
      </Suspense>
    </div>
  );
}

function ConversionsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading conversions">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-5 w-72" />
        </div>
        <Skeleton className="h-10 w-40 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCardsSkeleton />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <TrafficCardSkeleton />
        <ListCardSkeleton rows={4} />
      </div>
    </div>
  );
}
