import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { updateSite } from "@/app/dashboard/actions";
import { DeleteSiteButton } from "@/components/dashboard/delete-site-button";
import { PageHeader } from "@/components/dashboard/page-header";
import { SiteForm } from "@/components/dashboard/site-form";
import { TrackingSnippet } from "@/components/dashboard/tracking-snippet";
import { TrackingToggle } from "@/components/dashboard/tracking-toggle";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getMySite } from "@/lib/dal/sites";
import { getAppOrigin, trackingSnippet } from "@/lib/snippet";

export const metadata: Metadata = {
  title: "Website settings",
};

export default function SiteSettingsPage({
  params,
}: PageProps<"/dashboard/[siteId]/settings">) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SiteSettings params={params} />
    </Suspense>
  );
}

async function SiteSettings({
  params,
}: Pick<PageProps<"/dashboard/[siteId]/settings">, "params">) {
  const { siteId } = await params;
  const site = await getMySite(siteId);
  if (!site) notFound();
  const snippet = trackingSnippet(await getAppOrigin(), site.trackingId);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        description={
          <>
            Manage <span className="font-medium text-foreground">{site.domain}</span>
          </>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Tracking code</CardTitle>
            <CardDescription>
              Add this snippet to the <code className="font-mono">&lt;head&gt;</code> of
              every page on {site.domain}. It loads asynchronously and sets no
              cookies.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <TrackingSnippet snippet={snippet} />
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg bg-muted/50 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">Tracking ID</dt>
                <dd className="mt-0.5 font-mono">{site.trackingId}</dd>
              </div>
              <div className="rounded-lg bg-muted/50 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">Reporting time zone</dt>
                <dd className="mt-0.5">{site.timezone}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Tracking</CardTitle>
              <CardDescription>
                Pause tracking at any time without removing the snippet.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TrackingToggle siteId={site.id} enabled={site.trackingEnabled} />
            </CardContent>
          </Card>

          <Card className="ring-destructive/25">
            <CardHeader>
              <CardTitle className="text-lg font-semibold text-destructive">
                Danger zone
              </CardTitle>
              <CardDescription>
                Delete this website and all of its analytics data permanently.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DeleteSiteButton siteId={site.id} domain={site.domain} />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold">General</CardTitle>
            <CardDescription>The website&apos;s name and domain.</CardDescription>
          </CardHeader>
          <CardContent>
            <SiteForm
              action={updateSite.bind(null, site.id)}
              defaultValues={{ name: site.name, domain: site.domain }}
              submitLabel="Save changes"
              pendingLabel="Saving…"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading settings">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-5 w-64" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  );
}
