import { Chapter, Note, Panel, stagger } from "./chapter";
import { SCROLL_DEPTH, TOP_PAGES } from "./data";

export function PagesChapter() {
  return (
    <Chapter
      id="pages"
      title="Which pages do people actually read?"
      description={
        <p>
          Opening a page isn&apos;t reading it. TrackZen shows how long people
          stay on each page and how far down they scroll, so you can see which
          pages hold attention and which lose people halfway.
        </p>
      }
    >
      <Panel className="grid gap-6 xl:grid-cols-[1fr_11rem]">
        <div className="min-w-0">
          <h3 className="font-semibold">Top pages, last 30 days</h3>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-2 font-normal">Page</th>
                <th scope="col" className="hidden pb-2 text-right font-normal whitespace-nowrap sm:table-cell">
                  Avg. time
                </th>
                <th scope="col" className="pb-2 pl-3 text-right font-normal whitespace-nowrap">
                  Read to 75%
                </th>
              </tr>
            </thead>
            <tbody>
              {TOP_PAGES.map((page, index) => (
                <tr key={page.path} className="border-t border-foreground/6">
                  <td className="py-2.5 pr-3">
                    <div className="relative">
                      <div
                        aria-hidden
                        className="reveal-x absolute inset-y-0 left-0 rounded-md bg-primary/14"
                        style={{ width: `${page.share}%`, ...stagger(index) }}
                      />
                      <div className="relative flex items-center justify-between gap-3 px-2.5 py-1.5">
                        <span className="truncate font-mono text-xs">{page.path}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {page.views}
                          <span className="sr-only"> views</span>
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="hidden py-2.5 text-right tabular-nums sm:table-cell">{page.time}</td>
                  <td className="py-2.5 pl-3 text-right">
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-foreground/8 sm:block">
                        <span
                          className="reveal-x block h-full rounded-full bg-chart-2"
                          style={{ width: `${page.read}%`, ...stagger(index + 2) }}
                        />
                      </span>
                      <span className="tabular-nums">{page.read}%</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ScrollDepth />

        <Note className="xl:col-span-2">
          Your home page is opened most but read least: only 38% of people get
          three quarters of the way down. That&apos;s the page to improve first.
        </Note>
      </Panel>
    </Chapter>
  );
}

// A page drawn as a tall card, with the share of visitors who reached each
// quarter of it.
function ScrollDepth() {
  return (
    <figure className="flex flex-col">
      <figcaption className="font-semibold">How far people scroll</figcaption>
      <div className="mt-4 flex flex-1 gap-3">
        <div
          aria-hidden
          className="relative w-16 shrink-0 overflow-hidden rounded-xl bg-foreground/[0.04] ring-1 ring-foreground/10"
        >
          {/* Fill gets fainter as fewer people get that far. */}
          {SCROLL_DEPTH.map((step, index) => (
            <div
              key={step.depth}
              className="absolute inset-x-0 bg-primary"
              style={{ top: `${index * 25}%`, height: "25%", opacity: step.share / 130 }}
            />
          ))}
          <div className="absolute inset-x-2.5 top-2.5 flex flex-col gap-1.5">
            <span className="h-1.5 w-8 rounded-full bg-foreground/30" />
            <span className="h-1 w-10 rounded-full bg-foreground/20" />
            <span className="h-1 w-7 rounded-full bg-foreground/20" />
          </div>
        </div>
        <ol className="flex flex-1 flex-col">
          {SCROLL_DEPTH.map((step) => (
            <li
              key={step.depth}
              className="flex flex-1 flex-col justify-center border-t border-dashed border-foreground/12 py-1.5 first:border-t-0"
            >
              <span className="text-lg font-semibold tabular-nums">{step.share}%</span>
              <span className="text-xs text-muted-foreground">reached {step.depth}%</span>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
