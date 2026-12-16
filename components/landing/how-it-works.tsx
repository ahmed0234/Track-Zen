import { Chapter, Panel } from "./chapter";

const STEPS = [
  {
    title: "Add your website",
    text: "Type its name and address. TrackZen gives it its own tracking code.",
  },
  {
    title: "Paste one line",
    text: "Into your site's <head>, once. WordPress, Next.js, SvelteKit, plain HTML and tag managers all work.",
  },
  {
    title: "Watch visits arrive",
    text: "Your first visits show up within seconds. Calls, bookings and forms are picked up from day one.",
  },
];

export function HowItWorks() {
  return (
    <Chapter
      id="how-it-works"
      title="Live on your website in two minutes"
      description={
        <p>
          No tags to configure, no events to define, no developer needed. If
          you can paste a line of text into your website, you can install
          TrackZen.
        </p>
      }
    >
      <Panel className="p-0 sm:p-0">
        <ol className="grid divide-y divide-foreground/6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {STEPS.map((step, index) => (
            <li key={step.title} className="p-5 sm:p-6">
              <span
                aria-hidden
                className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
              >
                {index + 1}
              </span>
              <h3 className="mt-4 font-semibold">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="border-t border-foreground/6 p-4 sm:p-6">
          <p className="text-sm text-muted-foreground">Your tracking code looks like this:</p>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-night/80 p-4 font-mono text-xs leading-relaxed ring-1 ring-foreground/8 sm:text-sm">
            <code>
              <span className="text-primary">&lt;script</span> defer{" "}
              <span className="text-chart-2">src</span>=&quot;https://track-zen…/t.js&quot;
              {"\n"}        <span className="text-chart-2">data-site</span>=&quot;tz_your_site_id&quot;
              <span className="text-primary">&gt;&lt;/script&gt;</span>
            </code>
          </pre>
        </div>
      </Panel>
    </Chapter>
  );
}
