// SVG path helpers for the landing page's illustrative charts. Plain
// arithmetic only (no trigonometry), so the server and every browser produce
// the same strings and hydration never mismatches.

export type Point = readonly [x: number, y: number];

const fmt = (n: number) => n.toFixed(2);

// Spread `values` across a width x height box (y grows downwards). `max` sets
// the top of the scale; `inset` keeps peaks off the top edge.
export function toPoints(
  values: readonly number[],
  width: number,
  height: number,
  max = Math.max(...values),
  inset = 0.08,
): Point[] {
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const top = max * (1 + inset);
  return values.map((value, index) => [index * step, height - (value / top) * height]);
}

// A smooth line through the points that never overshoots between them
// (monotone cubic interpolation, Fritsch–Carlson).
export function linePath(points: readonly Point[]): string {
  const n = points.length;
  if (n === 0) return "";
  if (n === 1) return `M${fmt(points[0][0])},${fmt(points[0][1])}`;

  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1][0] - points[i][0];
    slopes.push(dx === 0 ? 0 : (points[i + 1][1] - points[i][1]) / dx);
  }
  const tangents: number[] = [slopes[0]];
  for (let i = 1; i < n - 1; i++) {
    tangents.push(slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2);
  }
  tangents.push(slopes[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i] / slopes[i];
    const b = tangents[i + 1] / slopes[i];
    const sum = a * a + b * b;
    if (sum > 9) {
      const tau = 3 / Math.sqrt(sum);
      tangents[i] = tau * a * slopes[i];
      tangents[i + 1] = tau * b * slopes[i];
    }
  }

  let d = `M${fmt(points[0][0])},${fmt(points[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = (x1 - x0) / 3;
    d += `C${fmt(x0 + third)},${fmt(y0 + tangents[i] * third)},${fmt(x1 - third)},${fmt(y1 - tangents[i + 1] * third)},${fmt(x1)},${fmt(y1)}`;
  }
  return d;
}

// The same line, closed down to the baseline, for an area fill.
export function areaPath(points: readonly Point[], baseline: number): string {
  if (points.length === 0) return "";
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath(points)}L${fmt(last[0])},${fmt(baseline)}L${fmt(first[0])},${fmt(baseline)}Z`;
}
