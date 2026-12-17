"use client";

import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SeriesPoint } from "@/lib/dal/analytics";
import { formatCount } from "@/lib/format";

const config = {
  visitors: { label: "Visitors", color: "var(--chart-1)" },
  pageviews: { label: "Page views", color: "var(--chart-1)" },
} satisfies ChartConfig;

type Metric = keyof typeof config;

// One metric at a time (switched with the tabs), so one color, one axis and
// no legend; the tab names the series.
export function TrafficChart({
  series,
  totals,
}: {
  series: SeriesPoint[];
  totals: Record<Metric, number>;
}) {
  const [metric, setMetric] = useState<Metric>("visitors");
  const empty = series.every((point) => point[metric] === 0);

  return (
    <div className="flex flex-col gap-4">
      <Tabs value={metric} onValueChange={(value) => setMetric(value as Metric)}>
        <TabsList>
          {(Object.keys(config) as Metric[]).map((key) => (
            <TabsTrigger key={key} value={key} className="gap-2 px-3">
              {config[key].label}
              <span className="font-sans text-xs text-muted-foreground tabular-nums">
                {formatCount(totals[key])}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="relative">
        <ChartContainer config={config} className="aspect-auto h-64 w-full sm:h-72">
          <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="traffic-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={`var(--color-${metric})`} stopOpacity={0.32} />
                <stop offset="100%" stopColor={`var(--color-${metric})`} stopOpacity={0.02} />
              </linearGradient>
              {/* The signal: violet into crimson along the period. Sized to
                  the chart, not the line, so a flat line still shows. */}
              <linearGradient
                id="traffic-stroke"
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2="100%"
                y1="0"
                y2="0"
              >
                <stop offset="0%" stopColor={`var(--color-${metric})`} />
                <stop offset="100%" stopColor="var(--signal-to)" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              minTickGap={28}
              interval="preserveStartEnd"
            />
            <YAxis
              width={40}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              tickFormatter={(value: number) => formatCount(value)}
            />
            <ChartTooltip
              cursor={{ strokeWidth: 1 }}
              content={
                <ChartTooltipContent
                  indicator="dot"
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as SeriesPoint | undefined)?.fullLabel
                  }
                />
              }
            />
            <Area
              dataKey={metric}
              type="monotone"
              stroke="url(#traffic-stroke)"
              strokeWidth={2.5}
              fill="url(#traffic-fill)"
              activeDot={{ r: 5, strokeWidth: 3, stroke: "var(--card)", fill: "var(--signal-to)" }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartContainer>
        {empty && (
          <p className="absolute inset-0 flex items-center justify-center pb-8 text-sm text-muted-foreground">
            No page views in this period yet
          </p>
        )}
      </div>

      {/* The same data as a table, for screen readers. */}
      <table className="sr-only">
        <caption>{config[metric].label} over time</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">{config[metric].label}</th>
          </tr>
        </thead>
        <tbody>
          {series.map((point) => (
            <tr key={point.key}>
              <th scope="row">{point.fullLabel}</th>
              <td>{point[metric]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
