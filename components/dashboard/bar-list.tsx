import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "cn";

import { formatCount } from "@/lib/format";

export type BarListItem = {
  key: string;
  label: ReactNode;
  value: number;
  // Accessible text for the label when it isn't plain text.
  title?: string;
  // Makes the row a link (e.g. to filter the dashboard by this row).
  href?: string;
  // Shown instead of the formatted value (e.g. a percentage).
  display?: string;
};

// Ranked list with a soft bar behind each row. One series, so one color; the
// label and the number carry the meaning, the bar only shows proportion.
export function BarList({
  items,
  labelHeader,
  valueHeader,
  className,
  max = Math.max(...items.map((item) => item.value), 1),
}: {
  items: BarListItem[];
  labelHeader: string;
  valueHeader: string;
  className?: string;
  // The value of a full-width bar. Defaults to the largest value.
  max?: number;
}) {

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-center justify-between px-2 pb-1 text-xs font-medium text-muted-foreground">
        <span>{labelHeader}</span>
        <span>{valueHeader}</span>
      </div>
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const row = (
            <>
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 rounded-md bg-primary/10 transition-[width] duration-500"
                style={{ width: `${Math.max((item.value / max) * 100, 2)}%` }}
              />
              <span className="relative min-w-0 truncate">{item.label}</span>
              <span className="relative shrink-0 font-medium tabular-nums">
                {item.display ?? formatCount(item.value)}
              </span>
            </>
          );
          const rowClass =
            "relative flex h-8 items-center justify-between gap-3 rounded-md px-2 text-sm";
          return (
            <li key={item.key} title={item.title}>
              {item.href ? (
                <Link
                  href={item.href}
                  scroll={false}
                  className={cn(
                    rowClass,
                    "outline-none hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  {row}
                </Link>
              ) : (
                <div className={rowClass}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
