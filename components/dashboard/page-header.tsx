import type { ReactNode } from "react";

// The title area of every dashboard page: a raised panel lit from its top
// right corner (the same crimson and violet light as the app background),
// with the page's controls (date range, filters, actions) on the right.
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="relative isolate overflow-hidden rounded-3xl bg-card/70 px-5 py-6 shadow-card ring-1 ring-foreground/8 backdrop-blur-sm sm:px-7 sm:py-7">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(30rem_14rem_at_100%_0%,var(--glow-4),transparent_70%),radial-gradient(36rem_18rem_at_85%_-20%,var(--glow-1),transparent_70%)]"
      />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-3xl leading-tight font-bold tracking-tight sm:text-[2.5rem]">
            {title}
          </h1>
          {description && (
            <div className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
              {description}
            </div>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
