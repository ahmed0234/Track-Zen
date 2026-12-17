import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";

import {
  ScrollDepthCard,
  SessionDurationCard,
  TopPagesEngagementCard,
} from "@/components/dashboard/engagement";
import {
  BreakdownCard,
  ListCardSkeleton,
  RecentActivityCard,
  ReferrersCard,
  SetupNotice,
  SourcesCard,
  StatCards,
  StatCardsSkeleton,
  TrafficCard,
  TrafficCardSkeleton,
  WebsitesCard,
} from "@/components/dashboard/overview";
import { PageHeader } from "@/components/dashboard/page-header";
import { RangeSelect } from "@/components/dashboard/range-select";
import {
  FilterNotice,
  TrafficFilterSelect,
  TrafficFilterSkeleton,
} from "@/components/dashboard/traffic-filter";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { filterKey, parseFilter } from "@/lib/analytics/filter";
import { parseRange } from "@/lib/analytics/ranges";
import { getPausedSiteIds, getWorkspacePlan } from "@/lib/dal/billing";
import { getWorkspaceSite } from "@/lib/dal/sites";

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
  const site = await getWorkspaceSite(siteId);
  if (!site) notFound();
  const query = await searchParams;
  // Ranges beyond the plan's report history fall back to the default.
  const [{ plan }, pausedSites] = await Promise.all([getWorkspacePlan(), getPausedSiteIds()]);
  const range = parseRange(query.range, plan.historyDays);
  // Visits from one channel and/or source (null: all traffic).
  const filter = parseFilter(query);
  const props = { site, range, filter };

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
            {pausedSites.has(site.id) ? (
              <Link href="/dashboard/billing">
                <Badge variant="destructive">Paused: over plan limit</Badge>
              </Link>
            ) : site.trackPageviews || site.trackConversions ? (
              <Badge variant="secondary" className="gap-1.5 text-success">
                <span className="size-1.5 rounded-full bg-success" aria-hidden />
                Tracking active
              </Badge>
            ) : (
              <Badge variant="outline">Tracking paused</Badge>
            )}
          </span>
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

      <Suspense fallback={null}>
        <SetupNotice site={site} />
      </Suspense>

      {filter && <FilterNotice filter={filter} range={range} />}

      <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Suspense fallback={<StatCardsSkeleton count={8} />}>
          <StatCards {...props} />
        </Suspense>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Suspense fallback={<TrafficCardSkeleton />}>
          <TrafficCard {...props} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton rows={4} />}>
          <SourcesCard {...props} />
        </Suspense>
      </div>

      <section aria-label="Engagement" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Suspense fallback={<ListCardSkeleton rows={6} />}>
          <SessionDurationCard {...props} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton rows={4} />}>
          <ScrollDepthCard {...props} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton className="md:col-span-2 xl:col-span-1" />}>
          <div className="md:col-span-2 xl:col-span-1 [&>*]:h-full">
            <ReferrersCard {...props} />
          </div>
        </Suspense>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Suspense fallback={<ListCardSkeleton rows={6} className="lg:col-span-2" />}>
          <TopPagesEngagementCard {...props} />
        </Suspense>
        <Suspense fallback={<ListCardSkeleton />}>
          <BreakdownCard {...props} />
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
        <StatCardsSkeleton count={8} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <TrafficCardSkeleton />
        <ListCardSkeleton rows={4} />
      </div>
    </div>
  );
}
