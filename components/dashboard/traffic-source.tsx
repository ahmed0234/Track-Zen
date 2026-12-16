import {
  channelLabel,
  sourceLabel,
  type Channel,
} from "@/lib/analytics/attribution";

// A traffic source's name with its channel in muted text, e.g.
// "Instagram  Organic social". The channel is left out when it's the name
// itself (Direct, Email without a platform…).
export function TrafficSource({ source, channel }: { source: string | null; channel: Channel | null }) {
  const name = sourceLabel(source, channel);
  const group = channelLabel(channel);
  return (
    <span className="truncate">
      {name}
      {name !== group && (
        <span className="ml-1.5 text-xs text-muted-foreground">{group}</span>
      )}
    </span>
  );
}

// Plain text for titles and accessible labels.
export function trafficSourceText(source: string | null, channel: Channel | null): string {
  const name = sourceLabel(source, channel);
  const group = channelLabel(channel);
  return name === group ? name : `${name} (${group})`;
}
