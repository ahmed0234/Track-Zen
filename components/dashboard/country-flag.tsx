import { cn } from "cn";

import { countryFlag, countryName } from "@/lib/format";

// A visitor's country flag, shown next to the country name. Decorative: the
// name beside it says the same, so screen readers skip it. Renders nothing
// for missing or invalid codes.
export function CountryFlag({ code, className }: { code: string | null | undefined; className?: string }) {
  const flag = countryFlag(code);
  if (!flag) return null;
  return (
    <span aria-hidden className={cn("shrink-0 font-flags leading-none", className)}>
      {flag}
    </span>
  );
}

// "City, Country" followed by the country's flag. `textClassName` limits the
// text (it truncates); the flag sits after it and always stays visible.
export function VisitorLocation({
  country,
  city,
  unknown,
  textClassName,
}: {
  country: string | null;
  city: string | null;
  unknown: string;
  textClassName?: string;
}) {
  if (!country) return <span className={cn("block truncate", textClassName)}>{unknown}</span>;
  const label = [city, countryName(country)].filter(Boolean).join(", ");
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={label}>
      <span className={cn("truncate", textClassName)}>{label}</span>
      <CountryFlag code={country} />
    </span>
  );
}
