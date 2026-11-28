"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { PeriodNav } from "./period-nav";

export function ExploreFilters({
  providers,
  projects,
  models,
  monthKey,
  monthLabel,
  monthIsCurrent,
  currentMonthKey,
}: {
  providers: string[];
  projects: string[];
  models: string[];
  monthKey: string;
  monthLabel: string;
  monthIsCurrent: boolean;
  currentMonthKey: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    // Filters change the activity set — return to the first page.
    next.delete("activityLimit");
    startTransition(() => {
      router.push(`/?${next.toString()}`);
    });
  }

  return (
    <div className={`flex flex-col gap-2 ${pending ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-3">
        <PeriodNav
          monthKey={monthKey}
          label={monthLabel}
          isCurrent={monthIsCurrent}
          currentMonthKey={currentMonthKey}
        />
        <Select
          value={params.get("provider") ?? ""}
          onChange={(v) => update("provider", v)}
          options={providers}
          allLabel="All providers"
          className="w-40"
        />
        <Select
          value={params.get("project") ?? ""}
          onChange={(v) => update("project", v)}
          options={projects}
          allLabel="All projects"
          className="w-40"
        />
        <Select
          value={params.get("model") ?? ""}
          onChange={(v) => update("model", v)}
          options={models}
          allLabel="All models"
          className="w-44"
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Attribution on activity detail · filters stay lean
      </p>
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
  allLabel,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  allLabel: string;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-ring ${className ?? ""}`}
    >
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}
