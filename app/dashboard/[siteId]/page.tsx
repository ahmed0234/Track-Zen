import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";

import {
  BreakdownCard,
  ListCardSkeleton,
  RecentActivityCard,
  ReferrersCard,
  SetupNotice,
  SourcesCard,
  StatCards,
  StatCardsSkeleton,
  TopPagesCard,
  TrafficCard,
  TrafficCardSkeleton,
  WebsitesCard,
} from "@/components/dashboard/overview";
import { PageHeader } from "@/components/dashboard/page-header";
import { RangeSelect } from "@/components/dashboard/range-select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { parseRange } from "@/lib/analytics/ranges";
import { getMySite } from "@/lib/dal/sites";

export const metadata: Metadata = {
  title: "Overview",
};

// The page itself is synchronous, so the skeleton below is part of the
// prerendered shell and shows instantly on navigation; the overview streams
// in behind it.
export default function SiteOverviewPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[siteId]">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <SiteOverview params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SiteOverview({
  params,
  searchParams,
}: Pick<PageProps<"/dashboard/[siteId]">, "params" | "searchParams">) {
  const { siteId } = await params;
  // Checks the session (redirects to sign-in) and ownership (404 otherwise).
  const site = await getMySite(siteId);
  if (!site) notFound();
  const range = parseRange((await searchParams).range);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={site.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <a
              href={`https://${site.domain}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
            >
              {site.domain}
              <ExternalLink className="size-3.5" aria-label="(opens in a new tab)" />
            </a>
            {site.trackPageviews || site.trackConversions ? (
              <Badge variant="secondary" className="gap-1.5 text-success">
                <span className="size-1.5 rounded-full bg-success" aria-hidden />
                Tracking active
              </Badge>
            ) : (
              <Badge variant="outline">Tracking paused</Badge>
            )}
          </span>
        }
        actions={<RangeSelect value={range} />}
      />

      <Suspense fallback={null}>
        <SetupNotice site={site} />
      </Suspense>

      <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Suspense fallback={<StatCardsSkeleton />}>
          <StatCards site={site} range={range} />
        </Suspense>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Suspense fallback={<TrafficCardSkeleton />}>
          <TrafficCard site={site} range={range} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton rows={4} />}>
          <SourcesCard site={site} range={range} />
        </Suspense>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Suspense fallback={<ListCardSkeleton />}>
          <TopPagesCard site={site} range={range} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton />}>
          <ReferrersCard site={site} range={range} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton className="md:col-span-2 xl:col-span-1" />}>
          <div className="md:col-span-2 xl:col-span-1 [&>*]:h-full">
            <BreakdownCard site={site} range={range} />
          </div>
        </Suspense>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Suspense fallback={<ListCardSkeleton rows={6} className="lg:col-span-2" />}>
          <RecentActivityCard site={site} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton rows={3} />}>
          <WebsitesCard currentId={site.id} />
        </Suspense>
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading overview">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-5 w-64" />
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
