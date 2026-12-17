"use client";

import { useEffect, useTransition } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

// Error boundary for dashboard pages: a page that fails to load (for example
// when the database is unreachable) shows this inside the dashboard shell, so
// the sidebar and the other pages keep working. The error itself is logged on
// the server; in production the browser only gets its digest, to match the
// server log.
export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Empty className="my-auto rounded-3xl border bg-card/60 py-16 shadow-card backdrop-blur-sm">
      <EmptyHeader>
        <EmptyMedia className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
          <TriangleAlert className="size-7" />
        </EmptyMedia>
        <EmptyTitle className="font-heading text-2xl font-bold">
          This page couldn&apos;t be loaded
        </EmptyTitle>
        <EmptyDescription className="text-base">
          Something went wrong on our side. Your data is safe. Try again in a
          moment.
          {digest && (
            <span className="mt-2 block font-mono text-xs">Error reference: {digest}</span>
          )}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button disabled={pending} onClick={() => startTransition(() => retry())}>
          {pending ? <Spinner data-icon="inline-start" /> : <RotateCw data-icon="inline-start" />}
          Try again
        </Button>
      </EmptyContent>
    </Empty>
  );
}
