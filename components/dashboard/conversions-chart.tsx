"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ConversionPoint } from "@/lib/dal/conversions";
import { formatCount } from "@/lib/format";

// Two series in the first two categorical slots, in order (a colorblind-
// validated pair, see globals.css). The legend names both, so color is never
// the only cue, and the tooltip and the table below give exact numbers.
const config = {
  clicks: { label: "CTA clicks", color: "var(--chart-1)" },
  forms: { label: "Form submissions", color: "var(--chart-2)" },
} satisfies ChartConfig;

type Series = keyof typeof config;
const SERIES: Series[] = ["clicks", "forms"];

// Conversions per hour or day, stacked: the bar's height is all conversions,
// its segments the two kinds.
export function ConversionsChart({
  series,
  totals,
}: {
  series: ConversionPoint[];
  totals: Record<Series, number>;
}) {
  const empty = series.every((point) => point.clicks + point.forms === 0);

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm" aria-label="Legend">
        {SERIES.map((key) => (
          <li key={key} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2.5 rounded-[3px]"
              style={{ backgroundColor: config[key].color }}
            />
            <span className="text-muted-foreground">{config[key].label}</span>
            <span className="font-medium tabular-nums">{formatCount(totals[key])}</span>
          </li>
        ))}
      </ul>

      <div className="relative">
        <ChartContainer config={config} className="aspect-auto h-64 w-full sm:h-72">
          <BarChart
            data={series}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            barCategoryGap="22%"
          >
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
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={
                <ChartTooltipContent
                  indicator="dot"
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as ConversionPoint | undefined)?.fullLabel
                  }
                />
              }
            />
            {/* A card-colored stroke leaves a thin gap between segments. */}
            <Bar
              dataKey="clicks"
              stackId="conversions"
              fill="var(--color-clicks)"
              stroke="var(--card)"
              strokeWidth={1}
              maxBarSize={36}
              isAnimationActive={false}
            />
            <Bar
              dataKey="forms"
              stackId="conversions"
              fill="var(--color-forms)"
              stroke="var(--card)"
              strokeWidth={1}
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
        {empty && (
          <p className="absolute inset-0 flex items-center justify-center pb-8 text-sm text-muted-foreground">
            No conversions in this period yet
          </p>
        )}
      </div>

      {/* The same data as a table, for screen readers. */}
      <table className="sr-only">
        <caption>Conversions over time</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">{config.clicks.label}</th>
            <th scope="col">{config.forms.label}</th>
          </tr>
        </thead>
        <tbody>
          {series.map((point) => (
            <tr key={point.key}>
              <th scope="row">{point.fullLabel}</th>
              <td>{point.clicks}</td>
              <td>{point.forms}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
