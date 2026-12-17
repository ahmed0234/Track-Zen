"use client";

import { useOptimistic, useTransition } from "react";
import { Eye, MousePointerClick, type LucideIcon } from "lucide-react";

import { setTrackingOption, type TrackingOption } from "@/app/dashboard/actions";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";

const OPTIONS: Record<
  TrackingOption,
  {
    icon: LucideIcon;
    label: string;
    description: string;
    on: string;
    off: string;
  }
> = {
  pageviews: {
    icon: Eye,
    label: "Page views",
    description:
      "Each page a visitor opens: its path, the referring site and campaign tags, and the visitor's country, device and browser.",
    on: "Page view tracking on",
    off: "Page view tracking off",
  },
  conversions: {
    icon: MousePointerClick,
    label: "CTA clicks & form submissions",
    description:
      "Clicks on conversion buttons such as Call now, Book now or Get a quote, and forms that are submitted successfully. Records the button or form name, where it sits (header, footer, main content…) and the page. What visitors type into forms is never read.",
    on: "CTA & form tracking on",
    off: "CTA & form tracking off",
  },
};

// One switch per kind of data. Each flips immediately (optimistic), then its
// server action saves only that switch, so they never affect each other. If
// saving fails, the switch falls back to the saved value and a toast explains.
export function TrackingControls({
  siteId,
  pageviews,
  conversions,
}: {
  siteId: string;
  pageviews: boolean;
  conversions: boolean;
}) {
  return (
    <FieldGroup className="gap-5">
      <TrackingSwitch siteId={siteId} option="pageviews" enabled={pageviews} />
      <FieldSeparator />
      <TrackingSwitch siteId={siteId} option="conversions" enabled={conversions} />
    </FieldGroup>
  );
}

function TrackingSwitch({
  siteId,
  option,
  enabled,
}: {
  siteId: string;
  option: TrackingOption;
  enabled: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic(enabled);
  const [pending, startTransition] = useTransition();
  const { icon: Icon, label, description, on, off } = OPTIONS[option];
  const id = `track-${option}`;

  return (
    <Field orientation="horizontal" className="items-start justify-between gap-6">
      <span
        aria-hidden
        className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-[inset_0_1px_0_oklch(1_0_0/0.18)] ring-1 ring-primary/15"
      >
        <Icon className="size-4.5" />
      </span>
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <FieldDescription id={`${id}-description`}>{description}</FieldDescription>
        <p className="text-xs font-medium" aria-live="polite">
          {optimistic ? (
            <span className="text-success">Collecting</span>
          ) : (
            <span className="text-muted-foreground">Off: nothing of this kind is collected</span>
          )}
        </p>
      </FieldContent>
      <Switch
        id={id}
        aria-describedby={`${id}-description`}
        checked={optimistic}
        disabled={pending}
        onCheckedChange={(checked) =>
          startTransition(async () => {
            setOptimistic(checked);
            const result = await setTrackingOption(siteId, option, checked);
            toast.add(
              result.ok
                ? { title: checked ? on : off, type: "success" }
                : {
                    title: `Couldn't update ${label.toLowerCase()}`,
                    description: "Please try again.",
                    type: "error",
                  },
            );
          })
        }
      />
    </Field>
  );
}
