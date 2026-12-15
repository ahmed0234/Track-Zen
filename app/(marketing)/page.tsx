import Link from "next/link";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Code2,
  Globe,
  MousePointerClick,
  Power,
  ShieldCheck,
  Zap,
} from "lucide-react";

import { Sparkline } from "@/components/dashboard/sparkline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { authRoutes } from "@/lib/auth-routes";

// Fully static: prerendered at build time and served from the CDN.

const features = [
  {
    icon: Globe,
    title: "Every website, one account",
    description:
      "Add all your sites and switch between them in a click. Each one keeps its own, fully separate analytics.",
  },
  {
    icon: ShieldCheck,
    title: "No cookies, no banners",
    description:
      "Visitors are counted with a daily-rotating anonymous hash. No cookies, no local storage, no stored IP addresses.",
  },
  {
    icon: Zap,
    title: "A tiny, non-blocking script",
    description:
      "One deferred script tag. It never slows your pages down and works with single-page apps out of the box.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "The numbers that matter",
    description:
      "Visitors, page views, top pages, traffic sources, countries and devices, on one clean dashboard.",
  },
  {
    icon: Power,
    title: "Tracking on your terms",
    description:
      "Pause or resume tracking for any website at any time. Changes take effect within a minute.",
  },
  {
    icon: MousePointerClick,
    title: "Live activity",
    description:
      "See who's on your site right now and the latest page views as they arrive.",
  },
];

const steps = [
  {
    title: "Add your website",
    description: "Enter its name and domain. You get a unique tracking ID.",
  },
  {
    title: "Paste the snippet",
    description: "Add one script tag to your site's <head>. That's the install.",
  },
  {
    title: "Watch the traffic",
    description: "Page views appear on your dashboard within seconds.",
  },
];

// Illustrative numbers for the product preview.
const preview = [
  { label: "Visitors", value: "24.8K", change: "+12.5%", trend: [8, 10, 9, 13, 12, 16, 15, 19, 18, 22] },
  { label: "Page views", value: "93.1K", change: "+16.1%", trend: [20, 24, 22, 28, 26, 31, 35, 33, 39, 42] },
  { label: "Views per visitor", value: "3.75", change: "+3.2%", trend: [5, 6, 5, 7, 6, 7, 8, 7, 8, 8] },
];

const previewPages = [
  { path: "/", share: 100 },
  { path: "/pricing", share: 64 },
  { path: "/blog/launch", share: 47 },
  { path: "/docs", share: 33 },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div aria-hidden className="absolute inset-0 -z-10 bg-dot-grid" />
        <div
          aria-hidden
          className="absolute -top-24 left-1/2 -z-10 size-[36rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
        />
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-4 pt-16 pb-12 text-center sm:px-6 sm:pt-24">
          <Badge variant="secondary" className="h-7 gap-1.5 px-3 text-sm">
            <ShieldCheck data-icon="inline-start" />
            Privacy-friendly website analytics
          </Badge>
          <h1 className="mt-6 max-w-3xl text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
            Understand your traffic.{" "}
            <span className="bg-linear-to-r from-primary to-chart-3 bg-clip-text text-transparent">
              Without the noise.
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-base text-pretty text-muted-foreground sm:text-lg">
            TrackZen shows who visits your websites, where they come from and
            what they read. Simple to install, easy to understand, respectful of
            your visitors.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              size="lg"
              nativeButton={false}
              render={<Link href={authRoutes.signUp} />}
              className="h-11 px-5 text-base"
            >
              Get started
              <ArrowRight data-icon="inline-end" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              nativeButton={false}
              render={<Link href="#how-it-works" />}
              className="h-11 px-5 text-base"
            >
              See how it works
            </Button>
          </div>
        </div>

        {/* Product preview (decorative) */}
        <div className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
          <div
            aria-hidden
            className="rounded-2xl bg-card/60 p-2 shadow-card ring-1 ring-foreground/8 backdrop-blur-sm"
          >
            <div className="rounded-xl bg-background/80 p-4 ring-1 ring-foreground/6 sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                    <Globe className="size-4" />
                  </span>
                  <span className="font-heading font-semibold">example.com</span>
                </div>
                <span className="rounded-lg px-3 py-1.5 text-xs text-muted-foreground ring-1 ring-foreground/10">
                  Last 30 days · example data
                </span>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {preview.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-end justify-between gap-2 rounded-xl bg-card p-4 shadow-card ring-1 ring-foreground/8"
                  >
                    <div className="text-left">
                      <p className="text-xs text-muted-foreground">{item.label}</p>
                      <p className="mt-1 font-heading text-2xl font-semibold">
                        {item.value}
                      </p>
                      <p className="mt-1 text-xs font-medium text-success">
                        {item.change}
                      </p>
                    </div>
                    <Sparkline values={item.trend} className="w-24" />
                  </div>
                ))}
              </div>
              <div className="mt-3 hidden gap-3 sm:grid sm:grid-cols-5">
                <div className="col-span-3 rounded-xl bg-card p-4 shadow-card ring-1 ring-foreground/8">
                  <p className="text-left text-xs text-muted-foreground">Visitors</p>
                  <Sparkline
                    values={[12, 14, 13, 17, 15, 19, 18, 16, 21, 24, 22, 27, 25, 29, 31, 28, 33, 36]}
                    className="mt-3 h-28 w-full"
                  />
                </div>
                <div className="col-span-2 flex flex-col gap-2.5 rounded-xl bg-card p-4 text-left shadow-card ring-1 ring-foreground/8">
                  <p className="text-xs text-muted-foreground">Top pages</p>
                  {previewPages.map((page) => (
                    <div key={page.path} className="relative h-7 rounded-md">
                      <div
                        className="absolute inset-y-0 left-0 rounded-md bg-primary/12"
                        style={{ width: `${page.share}%` }}
                      />
                      <span className="relative flex h-full items-center px-2 text-xs">
                        {page.path}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            Everything you need. Nothing you don&apos;t.
          </h2>
          <p className="mt-4 text-muted-foreground">
            Clear analytics for every website you run, without the complexity of
            enterprise tools.
          </p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, description }) => (
            <Card key={title} className="bg-card/80 backdrop-blur-sm">
              <CardHeader>
                <span className="mb-2 flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                  <Icon className="size-5" />
                </span>
                <CardTitle className="text-lg">{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="mx-auto grid w-full max-w-6xl scroll-mt-20 items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2"
      >
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            Up and running in two minutes
          </h2>
          <ol className="mt-8 flex flex-col gap-6">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-sm font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-heading text-lg font-semibold">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-muted-foreground">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <Card className="bg-card/80 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Code2 className="size-4 text-primary" />
              Your tracking snippet
            </CardTitle>
            <CardDescription>
              Paste it into the &lt;head&gt; of every page.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed sm:text-sm">
              <code>
                <span className="text-primary">&lt;script</span> defer src=&quot;https://…/t.js&quot;
                {"\n"}  data-site=&quot;tz_XXXXXXXXXXXXXX&quot;
                <span className="text-primary">&gt;&lt;/script&gt;</span>
              </code>
            </pre>
          </CardContent>
        </Card>
      </section>

      {/* Call to action */}
      <section className="mx-auto w-full max-w-6xl px-4 pt-4 pb-24 sm:px-6">
        <div className="relative isolate overflow-hidden rounded-3xl bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12">
          <div
            aria-hidden
            className="absolute -top-20 -right-20 -z-10 size-72 rounded-full bg-chart-3/40 blur-3xl"
          />
          <div
            aria-hidden
            className="absolute -bottom-24 -left-16 -z-10 size-72 rounded-full bg-chart-5/30 blur-3xl"
          />
          <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            Start understanding your visitors today
          </h2>
          <p className="mx-auto mt-4 max-w-lg opacity-85">
            Create an account, add your first website and see your first page
            views in minutes.
          </p>
          <Button
            size="lg"
            variant="secondary"
            nativeButton={false}
            render={<Link href={authRoutes.signUp} />}
            className="mt-8 h-11 px-5 text-base"
          >
            Create your account
            <ArrowRight data-icon="inline-end" />
          </Button>
        </div>
      </section>
    </>
  );
}
