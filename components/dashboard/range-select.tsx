"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ChevronDown, Lock, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { dashboardQuery, type TrafficFilter } from "@/lib/analytics/filter-url";
import { RANGES, type RangeKey } from "@/lib/analytics/ranges";

// Date range picker. The range lives in the URL (?range=7d), so it can be
// shared and survives reloads; a traffic filter in the URL is kept. The old
// data stays on screen, with a spinner, until the new range has loaded.
// Ranges longer than the plan's history (maxDays) are shown locked, with a
// link to the plans; the pages ignore them in the URL too (parseRange).
export function RangeSelect({
  value,
  filter = null,
  maxDays = Infinity,
}: {
  value: RangeKey;
  filter?: TrafficFilter | null;
  maxDays?: number;
}) {
  const locked = (Object.keys(RANGES) as RangeKey[]).some((key) => RANGES[key].days > maxDays);
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" className="h-10 rounded-xl bg-background/70 px-3 shadow-[inset_0_1px_0_oklch(1_0_0/0.06)]" aria-busy={pending} />
        }
      >
        {pending ? <Spinner data-icon="inline-start" /> : <CalendarDays data-icon="inline-start" />}
        {RANGES[value].label}
        <ChevronDown data-icon="inline-end" className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next: RangeKey) =>
              startTransition(() =>
                router.push(`${pathname}${dashboardQuery(next, filter)}`, { scroll: false }),
              )
            }
          >
            {(Object.keys(RANGES) as RangeKey[]).map((key) => (
              <DropdownMenuRadioItem key={key} value={key} disabled={RANGES[key].days > maxDays}>
                {RANGES[key].label}
                {RANGES[key].days > maxDays && (
                  <Lock className="ml-auto size-3.5 text-muted-foreground" aria-label="(paid plans)" />
                )}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        {locked && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/dashboard/billing" />}>
              <Sparkles />
              Longer history on paid plans
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
