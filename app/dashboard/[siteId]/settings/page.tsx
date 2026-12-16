import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { updateSite } from "@/app/dashboard/actions";
import { DeleteSiteButton } from "@/components/dashboard/delete-site-button";
import { PageHeader } from "@/components/dashboard/page-header";
import { SiteForm } from "@/components/dashboard/site-form";
import { TrackingSnippet } from "@/components/dashboard/tracking-snippet";
import { TrackingLinks } from "@/components/dashboard/tracking-links";
import { TrackingControls } from "@/components/dashboard/tracking-controls";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getWorkspaceSite } from "@/lib/dal/sites";
import { can, getActiveWorkspace } from "@/lib/dal/workspaces";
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
  const [site, workspace] = await Promise.all([getWorkspaceSite(siteId), getActiveWorkspace()]);
  if (!site) notFound();
  // Members see the settings read-only; the actions check the same rule.
  const canManage = can(workspace, "sites:manage");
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
              <CardTitle className="text-lg font-semibold">What to track</CardTitle>
              <CardDescription>
                Turn each kind of data on or off independently, without
                touching the snippet. Changes apply within a few minutes.
                No cookies are set and no IP addresses are stored.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {canManage ? (
                <TrackingControls
                  siteId={site.id}
                  pageviews={site.trackPageviews}
                  conversions={site.trackConversions}
                />
              ) : (
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <ReadOnlyValue
                    label="Page views and engagement"
                    value={site.trackPageviews ? "On" : "Off"}
                  />
                  <ReadOnlyValue
                    label="CTA clicks and form submissions"
                    value={site.trackConversions ? "On" : "Off"}
                  />
                </dl>
              )}
            </CardContent>
          </Card>

          {canManage && (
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
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-semibold">General</CardTitle>
              <CardDescription>The website&apos;s name and domain.</CardDescription>
            </CardHeader>
            <CardContent>
              {canManage ? (
                <SiteForm
                  action={updateSite.bind(null, site.id)}
                  defaultValues={{ name: site.name, domain: site.domain }}
                  submitLabel="Save changes"
                  pendingLabel="Saving…"
                />
              ) : (
                <div className="flex flex-col gap-3">
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <ReadOnlyValue label="Name" value={site.name} />
                    <ReadOnlyValue label="Domain" value={site.domain} />
                  </dl>
                  <p className="text-sm text-muted-foreground">
                    Only the workspace&apos;s owner and admins can change these
                    settings.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <DetectionCard />
        </div>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Tracking links</CardTitle>
            <CardDescription>
              Visits are attributed automatically from ad click IDs and the
              referring site (Google, Facebook, Yelp…). Some apps, including
              Instagram, TikTok and email apps, hide where visitors came from.
              Use a tagged link there so those visits and their conversions are
              credited to the right place instead of looking direct.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TrackingLinks domain={site.domain} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ReadOnlyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/50 px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

const code = "rounded bg-muted px-1 py-0.5 font-mono text-[0.8125rem] text-foreground";

// How the snippet recognizes conversions, and how to adjust it.
function DetectionCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">How CTAs and forms are detected</CardTitle>
        <CardDescription>
          Works automatically with the snippet above, on WordPress, plain HTML,
          Next.js and other frameworks, including buttons added after the page
          loads.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm leading-relaxed">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-muted-foreground marker:text-primary/60">
          <li>
            <span className="text-foreground">Counted as CTA clicks:</span>{" "}
            buttons and links that ask for an action, such as Call now, Book
            now, Get a quote, Hire me, Contact us, Schedule a consultation or
            Request a callback, plus phone, email, WhatsApp and booking-service
            links.
          </li>
          <li>
            <span className="text-foreground">Not counted:</span> Learn more,
            Read more, See results, plain menu links and other navigation.
            Each button counts once per page view.
          </li>
          <li>
            <span className="text-foreground">Form submissions</span> count only
            once the form is sent successfully: not when validation fails, and
            not for search, sign-in or comment forms.
          </li>
        </ul>
        <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3">
          <p className="font-medium">Fine-tune with HTML attributes</p>
          <dl className="grid gap-2 text-muted-foreground">
            <div>
              <dt className="inline">
                <code className={code}>data-tz-cta=&quot;Name&quot;</code>
              </dt>{" "}
              <dd className="inline">tracks any element as a CTA, under that name.</dd>
            </div>
            <div>
              <dt className="inline">
                <code className={code}>data-tz-ignore</code>
              </dt>{" "}
              <dd className="inline">never tracks the element or form, or anything inside it.</dd>
            </div>
            <div>
              <dt className="inline">
                <code className={code}>data-tz-form=&quot;Name&quot;</code>
              </dt>{" "}
              <dd className="inline">names a form in your reports.</dd>
            </div>
            <div>
              <dt className="inline">
                <code className={code}>data-tz-section=&quot;Name&quot;</code>
              </dt>{" "}
              <dd className="inline">names the page section its CTAs belong to.</dd>
            </div>
          </dl>
        </div>
      </CardContent>
    </Card>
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
