import type { ReactNode } from "react";
import { cn } from "cn";

import { formatCount } from "@/lib/format";

export type BarListItem = {
  key: string;
  label: ReactNode;
  value: number;
  // Accessible text for the label when it isn't plain text.
  title?: string;
};

// Ranked list with a soft bar behind each row. One series, so one color; the
// label and the number carry the meaning, the bar only shows proportion.
export function BarList({
  items,
  labelHeader,
  valueHeader,
  className,
}: {
  items: BarListItem[];
  labelHeader: string;
  valueHeader: string;
  className?: string;
}) {
  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-center justify-between px-2 pb-1 text-xs font-medium text-muted-foreground">
        <span>{labelHeader}</span>
        <span>{valueHeader}</span>
      </div>
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li
            key={item.key}
            title={item.title}
            className="relative flex h-8 items-center justify-between gap-3 rounded-md px-2 text-sm"
          >
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 rounded-md bg-primary/10 transition-[width] duration-500"
              style={{ width: `${Math.max((item.value / max) * 100, 2)}%` }}
            />
            <span className="relative min-w-0 truncate">{item.label}</span>
            <span className="relative shrink-0 font-medium tabular-nums">
              {formatCount(item.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
