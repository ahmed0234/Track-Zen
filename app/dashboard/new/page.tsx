import type { Metadata } from "next";
import { Code2, Globe, LineChart } from "lucide-react";

import { createSite } from "@/app/dashboard/actions";
import { PageHeader } from "@/components/dashboard/page-header";
import { SiteForm } from "@/components/dashboard/site-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUserId } from "@/lib/dal/sites";

export const metadata: Metadata = {
  title: "Add website",
};

const steps = [
  { icon: Globe, title: "Add your website", text: "Name it and enter its domain." },
  { icon: Code2, title: "Install the snippet", text: "One script tag in your site's <head>." },
  { icon: LineChart, title: "See your traffic", text: "Page views appear within seconds." },
];

export default async function NewSitePage() {
  await requireUserId();

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Add a website"
        description="Each website gets its own tracking ID and its own, separate analytics."
      />
      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Website details</CardTitle>
            <CardDescription>You can change these later in settings.</CardDescription>
          </CardHeader>
          <CardContent>
            <SiteForm
              action={createSite}
              submitLabel="Add website"
              pendingLabel="Adding…"
              sendTimezone
            />
          </CardContent>
        </Card>
        <ol className="flex flex-col gap-3 lg:col-span-2">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <li
              key={title}
              className="flex items-start gap-4 rounded-xl bg-card/60 p-4 ring-1 ring-foreground/8 backdrop-blur-sm"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="font-heading font-semibold">
                  <span className="text-muted-foreground">{index + 1}.</span> {title}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
