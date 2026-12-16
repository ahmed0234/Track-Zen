import { Filter, TrendingUp } from "lucide-react";
import { cn } from "cn";

import { Chapter, Note, Panel } from "./chapter";
import { SOURCE_TABLE } from "./data";

export function MarketingChapter() {
  return (
    <Chapter
      id="marketing"
      title="Which marketing is worth it?"
      description={
        <p>
          Put every source side by side: how many people it sends, how long
          they stay and how many of them get in touch. Then spend your time and
          budget where the enquiries come from.
        </p>
      }
      points={[
        {
          icon: TrendingUp,
          title: "See what's growing",
          text: "Each source's visitors are compared with the period before.",
        },
        {
          icon: Filter,
          title: "One click to focus",
          text: "Pick a source and the whole dashboard shows only the visits it brought.",
        },
      ]}
    >
      <Panel>
        <h3 className="font-semibold">Sources compared, last 30 days</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-2.5 pl-3 font-normal">Source</th>
                <th scope="col" className="pb-2.5 text-right font-normal">Visitors</th>
                <th scope="col" className="pb-2.5 text-right font-normal">Avg. duration</th>
                <th scope="col" className="pb-2.5 text-right font-normal">Bounce</th>
                <th scope="col" className="pb-2.5 text-right font-normal">Forms sent</th>
                <th scope="col" className="pr-3 pb-2.5 text-right font-normal">Conv. rate</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {SOURCE_TABLE.map((row) => (
                <tr
                  key={row.name}
                  className={cn(
                    "border-t border-foreground/6",
                    row.best && "bg-success/8",
                  )}
                >
                  <th scope="row" className="py-3 pl-3 text-left font-medium">
                    {row.name}
                  </th>
                  <td className="py-3 text-right">{row.visitors}</td>
                  <td className="py-3 text-right text-muted-foreground">{row.duration}</td>
                  <td className="py-3 text-right text-muted-foreground">{row.bounce}</td>
                  <td className="py-3 text-right">{row.conversions}</td>
                  <td className="py-3 pr-3 text-right">
                    <span
                      className={cn(
                        "rounded-md px-1.5 py-0.5",
                        row.best ? "bg-success/15 font-semibold text-success" : "",
                      )}
                    >
                      {row.rate}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note className="mt-5">
          Yelp and your Google Business Profile send fewer visitors than Google
          Ads, but twice as many of them send a form. Keeping those listings up
          to date is worth the time.
        </Note>
      </Panel>
    </Chapter>
  );
}
