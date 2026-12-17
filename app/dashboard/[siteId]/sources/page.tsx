import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ListCardSkeleton } from "@/components/dashboard/overview";
import { PageHeader } from "@/components/dashboard/page-header";
import { RangeSelect } from "@/components/dashboard/range-select";
import { SourceComparisonCards } from "@/components/dashboard/sources";
import {
  FilterNotice,
  TrafficFilterSelect,
  TrafficFilterSkeleton,
} from "@/components/dashboard/traffic-filter";
import { Skeleton } from "@/components/ui/skeleton";
import { filterKey, parseFilter } from "@/lib/analytics/filter";
import { parseRange } from "@/lib/analytics/ranges";
import { getWorkspacePlan } from "@/lib/dal/billing";
import { getWorkspaceSite } from "@/lib/dal/sites";

export const metadata: Metadata = {
  title: "Sources",
};

// Same structure as the overview: the page is synchronous, so the skeleton is
// part of the prerendered shell, and the tables stream in behind it.
export default function SiteSourcesPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[siteId]/sources">) {
  return (
    <Suspense fallback={<SourcesSkeleton />}>
      <SiteSources params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SiteSources({
  params,
  searchParams,
}: Pick<PageProps<"/dashboard/[siteId]/sources">, "params" | "searchParams">) {
  const { siteId } = await params;
  // Checks the session (redirects to sign-in) and ownership (404 otherwise).
  const site = await getWorkspaceSite(siteId);
  if (!site) notFound();
  const query = await searchParams;
  // Ranges beyond the plan's report history fall back to the default.
  const { plan } = await getWorkspacePlan();
  const range = parseRange(query.range, plan.historyDays);
  const filter = parseFilter(query);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Sources"
        description={
          <>
            Compare channels and platforms on{" "}
            <span className="font-medium text-foreground">{site.domain}</span>: visits,
            engagement and conversions
          </>
        }
        actions={
          <>
            <Suspense key={filterKey(filter)} fallback={<TrafficFilterSkeleton />}>
              <TrafficFilterSelect site={site} range={range} filter={filter} />
            </Suspense>
            <RangeSelect value={range} filter={filter} maxDays={plan.historyDays} />
          </>
        }
      />

      {filter && <FilterNotice filter={filter} range={range} />}

      <Suspense
        fallback={
          <>
            <ListCardSkeleton rows={5} />
            <ListCardSkeleton rows={8} />
          </>
        }
      >
        <SourceComparisonCards site={site} range={range} filter={filter} />
      </Suspense>

      <p className="text-xs text-muted-foreground">
        Each visit (session) is credited to the source it came from; a direct
        return visit keeps the visitor&apos;s earlier source that day. A visitor
        who came from two sources counts under each, sessions only once. CTA
        clicks and conversions are credited when they happen. Conversion rate:
        visitors who submitted a form, out of visitors.
      </p>
    </div>
  );
}

function SourcesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading sources">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-5 w-80" />
        </div>
        <Skeleton className="h-10 w-72 rounded-lg" />
      </div>
      <ListCardSkeleton rows={5} />
      <ListCardSkeleton rows={8} />
    </div>
  );
}
