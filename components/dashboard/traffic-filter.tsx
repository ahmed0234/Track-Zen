import { Filter } from "lucide-react";

import {
  ClearFilterLink,
  SourceFilter,
  type FilterGroup,
  type FilterOption,
} from "@/components/dashboard/source-filter";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CHANNELS,
  channelLabel,
  sourceLabel,
  type Channel,
} from "@/lib/analytics/attribution";
import {
  filterKey,
  filterLabel,
  type TrafficFilter,
} from "@/lib/analytics/filter";
import type { RangeKey } from "@/lib/analytics/ranges";
import { getFilterOptions } from "@/lib/dal/engagement";
import type { OwnedSite } from "@/lib/dal/sites";

// The traffic source picker with options from the site's own data: the
// channels and sources its visits came from in the selected range.
export async function TrafficFilterSelect({
  site,
  range,
  filter,
}: {
  site: OwnedSite;
  range: RangeKey;
  filter: TrafficFilter | null;
}) {
  const { channels, sources } = await getFilterOptions(site, range);

  const channelOptions: FilterOption[] = channels
    .toSorted((a, b) => order(a) - order(b))
    .map((channel) => ({
      filter: { channel: channel ?? "unknown", source: null },
      label: channel ? channelLabel(channel) : "Unknown",
    }));
  const sourceOptions: FilterOption[] = sources.map(({ source, channel }) => ({
    filter: { channel, source },
    label: sourceLabel(source, channel),
    detail: channelLabel(channel),
  }));
  // A platform seen in more than one channel (Google Search and Google Ads,
  // Instagram organic and paid) can also be picked as a whole.
  const channelsBySource = new Map<string, Set<Channel>>();
  for (const { source, channel } of sources) {
    channelsBySource.set(source, (channelsBySource.get(source) ?? new Set()).add(channel));
  }
  const platformOptions: FilterOption[] = [...channelsBySource]
    .filter(([, seen]) => seen.size > 1)
    .map(([source]) => ({
      filter: { channel: null, source },
      label: filterLabel({ channel: null, source }),
    }));

  const groups: FilterGroup[] = [
    { label: "Traffic", options: [{ filter: null, label: "All traffic" }] },
    ...(channelOptions.length ? [{ label: "Channels", options: channelOptions }] : []),
    ...(sourceOptions.length ? [{ label: "Sources", options: sourceOptions }] : []),
    ...(platformOptions.length
      ? [{ label: "Platforms, all channels", options: platformOptions }]
      : []),
  ];
  // A filter from a shared link that has no visits in this range stays
  // selectable, so the picker always shows what's applied.
  const known = new Set(groups.flatMap((group) => group.options.map((o) => filterKey(o.filter))));
  if (filter && !known.has(filterKey(filter))) {
    groups.splice(1, 0, {
      label: "Selected",
      options: [{ filter, label: filterLabel(filter) }],
    });
  }

  return (
    <SourceFilter
      groups={groups}
      value={filter}
      label={filter ? filterLabel(filter) : "All traffic"}
      range={range}
    />
  );
}

const order = (channel: Channel | null) =>
  channel ? CHANNELS.indexOf(channel) : CHANNELS.length;

export function TrafficFilterSkeleton() {
  return <Skeleton className="h-10 w-36 rounded-lg" />;
}

// Shown under the header while a filter is applied.
export function FilterNotice({
  filter,
  range,
  note,
}: {
  filter: TrafficFilter;
  range: RangeKey;
  note?: string;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-secondary/50 py-1.5 pr-1.5 pl-3.5 text-sm"
    >
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <Filter className="size-4 shrink-0 text-primary" aria-hidden />
        <span>
          Showing visits from{" "}
          <span className="font-semibold">{filterLabel(filter)}</span>
          {filter.channel && filter.source === null && filter.channel !== "unknown" && (
            <span className="text-muted-foreground"> (all sources)</span>
          )}
        </span>
        {note && <span className="text-muted-foreground">{note}</span>}
      </span>
      <ClearFilterLink range={range} />
    </div>
  );
}
