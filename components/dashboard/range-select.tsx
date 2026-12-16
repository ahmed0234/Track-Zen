"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { dashboardQuery, type TrafficFilter } from "@/lib/analytics/filter-url";
import { RANGES, type RangeKey } from "@/lib/analytics/ranges";

// Date range picker. The range lives in the URL (?range=7d), so it can be
// shared and survives reloads; a traffic filter in the URL is kept. The old
// data stays on screen, with a spinner, until the new range has loaded.
export function RangeSelect({
  value,
  filter = null,
}: {
  value: RangeKey;
  filter?: TrafficFilter | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" className="h-10 bg-card/80 px-3" aria-busy={pending} />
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
              <DropdownMenuRadioItem key={key} value={key}>
                {RANGES[key].label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
