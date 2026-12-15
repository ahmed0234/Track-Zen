import { useId } from "react";
import { cn } from "cn";

// Tiny trend line with a soft fill. Pure SVG, so it renders on the server
// with no chart library. Decorative: the number beside it carries the value.
export function Sparkline({
  values,
  className,
}: {
  values: number[];
  className?: string;
}) {
  const id = useId();
  const width = 120;
  const height = 36;
  const pad = 2;
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const points = values.map((value, index) => [
    pad + index * step,
    height - pad - (value / max) * (height - pad * 2),
  ]);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `M${pad},${height} L${line.replaceAll(" ", " L")} L${width - pad},${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden
      className={cn("h-9 w-28 overflow-visible text-chart-1", className)}
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.28} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      {values.length > 1 && (
        <>
          <path d={area} fill={`url(#${id})`} />
          <polyline
            points={line}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  );
}
