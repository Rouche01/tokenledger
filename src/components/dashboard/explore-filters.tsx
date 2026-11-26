"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export function ExploreFilters({
  providers,
  projects,
  models,
}: {
  providers: string[];
  projects: string[];
  models: string[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    startTransition(() => {
      router.push(`/?${next.toString()}`);
    });
  }

  return (
    <div
      className={`flex flex-wrap gap-3 ${pending ? "opacity-60" : ""}`}
      data-pending={pending || undefined}
    >
      <Select
        label="Provider"
        value={params.get("provider") ?? ""}
        onChange={(v) => update("provider", v)}
        options={providers}
      />
      <Select
        label="Project"
        value={params.get("project") ?? ""}
        onChange={(v) => update("project", v)}
        options={projects}
      />
      <Select
        label="Model"
        value={params.get("model") ?? ""}
        onChange={(v) => update("model", v)}
        options={models}
      />
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-ink-muted">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-[10rem] rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-sm text-ink outline-none focus:border-accent"
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
