import { Monitor, ShieldCheck, Smartphone, Tablet } from "lucide-react";
import { cn } from "cn";

import { CountryFlag } from "@/components/dashboard/country-flag";

import { Chapter, Panel, Tile, stagger } from "./chapter";
import { BROWSERS, COUNTRIES, DEVICES, SYSTEMS, TONE_FILL } from "./data";

const DEVICE_ICONS = { Mobile: Smartphone, Desktop: Monitor, Tablet };

export function VisitorsChapter() {
  return (
    <Chapter
      id="visitors"
      title="Who are your visitors?"
      description={
        <p>
          Which countries and cities they visit from, and whether they use a
          phone, a tablet or a computer. Good to know when most of your
          visitors are on a phone and your booking form is hard to fill in on
          one.
        </p>
      }
    >
      <Panel className="grid gap-2.5 sm:grid-cols-2">
        <Tile>
          <h3 className="text-sm font-semibold">Countries</h3>
          <ul className="mt-3 flex flex-col gap-2.5">
            {COUNTRIES.map((country, index) => (
              <li key={country.code} className="text-sm">
                <div className="flex items-center gap-2">
                  <CountryFlag code={country.code} className="text-base" />
                  <span className="min-w-0 flex-1 truncate">{country.name}</span>
                  <span className="text-muted-foreground tabular-nums">{country.share}%</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-foreground/6">
                  <div
                    className="reveal-x h-full rounded-full bg-chart-1"
                    style={{ width: `${(country.share / COUNTRIES[0].share) * 100}%`, ...stagger(index) }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Tile>

        <Tile className="flex flex-col">
          <h3 className="text-sm font-semibold">Devices</h3>
          <div className="flex flex-1 flex-col justify-center gap-6 py-4">
            <div aria-hidden className="flex h-3 gap-1 overflow-hidden rounded-full">
              {DEVICES.map((device, index) => (
                <div
                  key={device.name}
                  className={cn("reveal-x h-full first:rounded-l-full last:rounded-r-full", TONE_FILL[device.tone])}
                  style={{ width: `${device.share}%`, ...stagger(index * 2) }}
                />
              ))}
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {DEVICES.map((device) => {
                const Icon = DEVICE_ICONS[device.name as keyof typeof DEVICE_ICONS];
                return (
                  <li key={device.name} className="flex flex-col items-start">
                    <Icon className="size-5 text-muted-foreground" aria-hidden />
                    <span className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
                      {device.share}%
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span aria-hidden className={cn("size-2 rounded-full", TONE_FILL[device.tone])} />
                      {device.name}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </Tile>

        <ShareList title="Browsers" items={BROWSERS} />
        <ShareList title="Operating systems" items={SYSTEMS} />

        <p className="flex items-start gap-2.5 px-1 pt-2 text-sm text-muted-foreground sm:col-span-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          Counted without cookies or stored IP addresses: each visitor gets an
          anonymous ID that changes every day.
        </p>
      </Panel>
    </Chapter>
  );
}

function ShareList({ title, items }: { title: string; items: { name: string; share: number }[] }) {
  return (
    <Tile>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-3 flex flex-col gap-2">
        {items.map((item, index) => (
          <li key={item.name} className="relative text-sm">
            <div
              aria-hidden
              className="reveal-x absolute inset-y-0 left-0 rounded-md bg-foreground/6"
              style={{ width: `${item.share}%`, ...stagger(index) }}
            />
            <div className="relative flex items-center justify-between px-2 py-1">
              <span>{item.name}</span>
              <span className="text-muted-foreground tabular-nums">{item.share}%</span>
            </div>
          </li>
        ))}
      </ul>
    </Tile>
  );
}
