"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { shiftMonth } from "@/lib/dates";

export function PeriodNav({
  monthKey,
  label,
  isCurrent,
  currentMonthKey,
}: {
  monthKey: string;
  label: string;
  isCurrent: boolean;
  /** Server-computed current UTC month (`YYYY-MM`) — avoids client Date hydration drift. */
  currentMonthKey: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function go(nextKey: string) {
    const sp = new URLSearchParams(params.toString());
    if (nextKey === currentMonthKey) sp.delete("month");
    else sp.set("month", nextKey);
    sp.delete("activityLimit");
    startTransition(() => {
      router.push(`/?${sp.toString()}`);
    });
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${pending ? "opacity-60" : ""}`}
    >
      <button
        type="button"
        aria-label="Previous month"
        onClick={() => go(shiftMonth(monthKey, -1))}
        className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-background hover:bg-accent"
      >
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-[7.5rem] text-center text-sm font-medium tabular-nums">
        {label}
      </span>
      <button
        type="button"
        aria-label="Next month"
        disabled={monthKey >= currentMonthKey}
        onClick={() => go(shiftMonth(monthKey, 1))}
        className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-background hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
      >
        <ChevronRight className="size-4" />
      </button>
      {!isCurrent ? (
        <button
          type="button"
          onClick={() => go(currentMonthKey)}
          className="h-9 rounded-md border border-border bg-background px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          This month
        </button>
      ) : null}
    </div>
  );
}
