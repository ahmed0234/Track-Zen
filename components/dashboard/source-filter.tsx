"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Filter, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import {
  dashboardQuery,
  filterKey,
  type TrafficFilter,
} from "@/lib/analytics/filter-url";
import type { RangeKey } from "@/lib/analytics/ranges";

export type FilterOption = {
  filter: TrafficFilter | null;
  label: string;
  // Muted text after the label (the channel of a source).
  detail?: string;
};

export type FilterGroup = { label: string; options: FilterOption[] };

// Traffic source picker: shows the dashboard for all traffic, one channel,
// one source in a channel (Instagram in Organic social) or one platform
// across channels (Instagram organic and paid). Lives in the URL next to the
// range, like RangeSelect. Options and labels come from the server.
export function SourceFilter({
  groups,
  value,
  label,
  range,
}: {
  groups: FilterGroup[];
  value: TrafficFilter | null;
  // The selected option's name.
  label: string;
  range: RangeKey;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const byKey = new Map(
    groups.flatMap((group) => group.options.map((option) => [filterKey(option.filter), option])),
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            className="h-10 max-w-64 rounded-xl bg-background/70 px-3 data-[active=true]:border-primary/40 data-[active=true]:bg-secondary/60"
            data-active={value !== null}
            aria-busy={pending}
          />
        }
      >
        {pending ? <Spinner data-icon="inline-start" /> : <Filter data-icon="inline-start" />}
        <span className="truncate">{label}</span>
        <ChevronDown data-icon="inline-end" className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 min-w-60">
        <DropdownMenuRadioGroup
          value={filterKey(value)}
          onValueChange={(key: string) => {
            const option = byKey.get(key);
            if (!option) return;
            startTransition(() =>
              router.push(`${pathname}${dashboardQuery(range, option.filter)}`, {
                scroll: false,
              }),
            );
          }}
        >
          {groups.map((group, index) => (
            <DropdownMenuGroup key={group.label}>
              {index > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
              {group.options.map((option) => (
                <DropdownMenuRadioItem key={filterKey(option.filter)} value={filterKey(option.filter)}>
                  <span className="truncate">{option.label}</span>
                  {option.detail && (
                    <span className="ml-auto pl-3 text-xs text-muted-foreground">{option.detail}</span>
                  )}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// "Showing visits from …" with a way back to all traffic.
export function ClearFilterLink({ range }: { range: RangeKey }) {
  const pathname = usePathname();
  return (
    <Button
      variant="ghost"
      size="sm"
      nativeButton={false}
      render={<Link href={`${pathname}${dashboardQuery(range, null)}`} scroll={false} />}
    >
      <X data-icon="inline-start" />
      Show all traffic
    </Button>
  );
}
