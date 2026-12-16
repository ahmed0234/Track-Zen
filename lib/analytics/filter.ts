// Traffic filter: restricts dashboard reports to visits from one channel
// and/or one source, e.g. all Organic social, only Instagram (organic and
// paid), or only Google Ads (source "google" in Paid search). Lives in the URL
// (?channel=…&source=…) next to ?range=, so a filtered view can be shared and
// survives reloads. Shared by Server Components (parsing, labels) and client
// components (links), so it has no server imports.

import {
  CHANNELS,
  CHANNEL_LABELS,
  PLATFORMS,
  sourceLabel,
  type Channel,
  type PlatformKey,
} from "@/lib/analytics/attribution";
import type { ChannelFilter, TrafficFilter } from "@/lib/analytics/filter-url";

export {
  dashboardQuery,
  filterKey,
  type ChannelFilter,
  type TrafficFilter,
} from "@/lib/analytics/filter-url";

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

// Null when nothing (valid) is selected.
export function parseFilter(params: {
  channel?: string | string[];
  source?: string | string[];
}): TrafficFilter | null {
  const rawChannel = first(params.channel);
  const rawSource = first(params.source)?.trim().toLowerCase();
  const channel =
    rawChannel === "unknown" || (CHANNELS as readonly string[]).includes(rawChannel ?? "")
      ? (rawChannel as ChannelFilter)
      : null;
  // Same shape as stored sources: platform keys, hosts, cleaned utm_source.
  const source =
    rawSource && /^[a-z0-9._-]{1,253}$/.test(rawSource) && channel !== "unknown" && channel !== "direct"
      ? rawSource
      : null;
  return channel || source ? { channel, source } : null;
}

export function channelFilterLabel(channel: ChannelFilter): string {
  return channel === "unknown" ? "Unknown" : CHANNEL_LABELS[channel];
}

const isPlatform = (key: string): key is PlatformKey => Object.hasOwn(PLATFORMS, key);

// "Instagram (Organic social)", "Google Ads", "All Instagram traffic".
export function filterLabel(filter: TrafficFilter): string {
  const { channel, source } = filter;
  if (source && channel) {
    // "unknown" never comes with a source (see parseFilter).
    const name = sourceLabel(source, channel as Channel);
    const group = CHANNEL_LABELS[channel as Channel];
    return name === group ? name : `${name} (${group})`;
  }
  if (source) {
    if (!isPlatform(source)) return `${source} (all channels)`;
    const platform: { name: string; ads?: string } = PLATFORMS[source];
    return platform.ads ? `${platform.name} and ${platform.ads}` : platform.name;
  }
  return channelFilterLabel(channel!);
}
