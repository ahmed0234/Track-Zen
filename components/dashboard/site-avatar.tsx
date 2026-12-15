import { cn } from "cn";

// Letter avatar for a website. Deliberately not the site's favicon: fetching
// it from a third-party service would leak the user's domains.
export function SiteAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-primary to-chart-3 font-heading text-sm font-semibold text-primary-foreground uppercase",
        className,
      )}
    >
      {name.trim().charAt(0) || "?"}
    </span>
  );
}
