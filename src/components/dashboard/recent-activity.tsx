"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

import type {
  ActivityGroupBy,
  ActivityRollupRow,
} from "@/lib/analytics/activity-rollup";
import { formatUsdCompact } from "@/lib/money";

const GROUP_OPTIONS: { value: ActivityGroupBy; label: string }[] = [
  { value: "model", label: "Model" },
  { value: "model-day", label: "Model + day" },
  { value: "raw", label: "Raw (endpoint)" },
];

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return String(n);
}

export function RecentActivity({
  rows,
  groupBy,
}: {
  rows: ActivityRollupRow[];
  groupBy: ActivityGroupBy;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [expanded, setExpanded] = useState<string | null>(
    rows[0] && groupBy !== "raw" ? rows[0].key : null,
  );

  function setGroupBy(next: ActivityGroupBy) {
    const sp = new URLSearchParams(params.toString());
    if (next === "model-day") sp.delete("groupBy");
    else sp.set("groupBy", next);
    startTransition(() => {
      router.push(`/?${sp.toString()}`);
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg tracking-tight text-ink">
            Recent activity
          </h2>
          <p className="text-xs text-ink-muted">
            Aggregated by default · expand a row to inspect provider endpoints
          </p>
        </div>
        <div
          className={`inline-flex rounded-md border border-ink/15 p-0.5 text-sm ${pending ? "opacity-60" : ""}`}
          role="tablist"
          aria-label="Group by"
        >
          {GROUP_OPTIONS.map((opt) => {
            const active = groupBy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setGroupBy(opt.value)}
                className={
                  active
                    ? "rounded-sm bg-ink px-3 py-1.5 text-paper"
                    : "rounded-sm px-3 py-1.5 text-ink-muted hover:text-ink"
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-right text-xs text-ink-muted">
        Rollups are a view layer; raw sync rows are never merged at ingest.
      </p>

      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">
          No usage yet — connect a provider and sync, or ingest tagged events.
        </p>
      ) : groupBy === "raw" ? (
        <RawTable rows={rows} />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => {
            const open = expanded === row.key;
            return (
              <li
                key={row.key}
                className="rounded-md border border-ink/10 bg-paper/60 px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-sm text-ink">
                      {row.model}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      {formatUsdCompact(row.costUsd)}
                      {" · "}
                      <span className="rounded-sm border border-ink/15 px-1.5 py-0.5">
                        {row.endpointCount} endpoint
                        {row.endpointCount === 1 ? "" : "s"}
                      </span>
                      {row.day ? ` · ${row.day}` : null}
                      {" · "}
                      {formatTokens(row.inputTokens + row.outputTokens)} tokens
                      {row.requests > 0 ? ` · ${row.requests} requests` : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-sm font-medium text-accent-deep underline-offset-2 hover:underline"
                    onClick={() =>
                      setExpanded((cur) => (cur === row.key ? null : row.key))
                    }
                  >
                    {open ? "Hide detail" : "Show detail"}
                  </button>
                </div>
                {open ? (
                  <ul className="mt-2 space-y-1 border-t border-ink/10 pt-2 pl-2 text-xs text-ink-muted">
                    {row.children.map((c) => (
                      <li
                        key={c.id}
                        className="font-mono tabular-nums leading-relaxed"
                      >
                        {c.model ?? "(rollup)"}
                        {c.endpoint ? ` · ${c.provider} / ${c.endpoint}` : ` · ${c.provider}`}
                        {" · "}
                        {formatUsdCompact(c.costUsd)}
                        {c.inputTokens != null || c.outputTokens != null
                          ? ` · ${formatTokens((c.inputTokens ?? 0) + (c.outputTokens ?? 0))} tokens`
                          : null}
                        {" · "}
                        {c.day}
                      </li>
                    ))}
                    <li className="pt-1 text-[0.7rem]">
                      Source:{" "}
                      {row.children[0]?.source === "provider_sync"
                        ? "provider sync (management key /activity when available)"
                        : row.children[0]?.source ?? "ingest"}
                    </li>
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function RawTable({ rows }: { rows: ActivityRollupRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-ink/15 text-xs uppercase tracking-wide text-ink-muted">
            <th className="py-2 pr-3 font-medium">Date</th>
            <th className="py-2 pr-3 font-medium">Model</th>
            <th className="py-2 pr-3 font-medium">Endpoint</th>
            <th className="py-2 pr-3 font-medium">Project</th>
            <th className="py-2 pr-3 font-medium text-right">Tokens</th>
            <th className="py-2 font-medium text-right">Cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = r.children[0]!;
            return (
              <tr key={r.key} className="border-b border-ink/8">
                <td className="py-2 pr-3 font-mono text-xs tabular-nums text-ink-muted">
                  {c.day}
                </td>
                <td className="max-w-[14rem] truncate py-2 pr-3 font-mono text-xs">
                  {c.model ?? "—"}
                </td>
                <td className="py-2 pr-3 text-xs text-ink-muted">
                  {c.endpoint
                    ? `${c.provider} / ${c.endpoint}`
                    : c.provider}
                </td>
                <td className="py-2 pr-3 text-ink-muted">
                  {c.project ?? "—"}
                </td>
                <td className="py-2 pr-3 text-right font-mono text-xs tabular-nums text-ink-muted">
                  {formatTokens((c.inputTokens ?? 0) + (c.outputTokens ?? 0))}
                </td>
                <td className="py-2 text-right font-mono text-xs tabular-nums">
                  {formatUsdCompact(c.costUsd)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-muted">
        Forensic mode shows the provider split that rollups intentionally hide.
      </p>
    </div>
  );
}
