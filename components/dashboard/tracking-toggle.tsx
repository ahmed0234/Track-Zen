"use client";

import { useOptimistic, useTransition } from "react";

import { setTrackingEnabled } from "@/app/dashboard/actions";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";

// Flips immediately (optimistic), then the server action saves it. If saving
// fails, the switch falls back to the saved value and a toast explains.
export function TrackingToggle({
  siteId,
  enabled,
}: {
  siteId: string;
  enabled: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic(enabled);
  const [pending, startTransition] = useTransition();

  return (
    <Field orientation="horizontal" className="items-start justify-between gap-6">
      <FieldContent>
        <FieldLabel htmlFor="tracking-enabled">Collect page views</FieldLabel>
        <FieldDescription>
          {optimistic
            ? "Page views from your site are being recorded."
            : "Paused. New page views are ignored; existing data is kept."}
        </FieldDescription>
      </FieldContent>
      <Switch
        id="tracking-enabled"
        checked={optimistic}
        disabled={pending}
        onCheckedChange={(checked) =>
          startTransition(async () => {
            setOptimistic(checked);
            const result = await setTrackingEnabled(siteId, checked);
            toast.add(
              result.ok
                ? {
                    title: checked ? "Tracking resumed" : "Tracking paused",
                    type: "success",
                  }
                : {
                    title: "Couldn't update tracking",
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
