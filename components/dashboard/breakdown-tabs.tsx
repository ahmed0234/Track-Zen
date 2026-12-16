"use client";

import { useState } from "react";

import { BarList, type BarListItem } from "@/components/dashboard/bar-list";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type BreakdownTab = {
  value: string;
  label: string;
  labelHeader: string;
  // Defaults to "Visitors".
  valueHeader?: string;
  items: BarListItem[];
  emptyText?: string;
};

// Countries / devices / browsers / systems, one at a time. The data for every
// tab arrives with the page, so switching is instant.
export function BreakdownTabs({ tabs }: { tabs: BreakdownTab[] }) {
  const [active, setActive] = useState(tabs[0]?.value);

  return (
    <Tabs value={active} onValueChange={(value) => setActive(value as string)}>
      <TabsList className="w-full">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="flex-1 px-1.5">
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="pt-3">
          {tab.items.length > 0 ? (
            <BarList
              items={tab.items}
              labelHeader={tab.labelHeader}
              valueHeader={tab.valueHeader ?? "Visitors"}
            />
          ) : (
            <p className="px-4 py-10 text-center text-sm text-balance text-muted-foreground">
              {tab.emptyText ?? "No data for this period"}
            </p>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
