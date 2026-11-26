"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function SyncOpenRouterButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  async function onSync() {
    setError(null);
    setOk(null);
    setHint(null);
    try {
      const res = await fetch("/api/sync/openrouter", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? `Sync failed (${res.status})`);
        return;
      }
      const first = body.results?.[0];
      if (first) {
        setOk(
          `Synced — daily $${Number(first.usageDaily ?? 0).toFixed(4)}, balance ${
            first.balanceUsd == null
              ? "n/a"
              : `$${Number(first.balanceUsd).toFixed(2)}`
          }${
            first.activityRows
              ? `, ${first.activityRows} model/day rows`
              : ""
          }`,
        );
        if (first.usedKeyDailyFallback) {
          setHint(
            "Using daily rollup (no per-model breakdown). Replace with an OpenRouter management key, then sync again.",
          );
        } else if (first.isManagementKey) {
          setHint("Management key — per-model activity imported.");
        }
      } else {
        setOk("Synced");
      }
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={onSync}
        disabled={disabled || pending}
        className="rounded-md bg-ink px-3 py-2 text-sm font-medium text-paper transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? "Syncing…" : "Sync OpenRouter"}
      </button>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {ok ? <p className="text-sm text-accent-deep">{ok}</p> : null}
      {hint ? <p className="max-w-md text-sm text-ink-muted">{hint}</p> : null}
    </div>
  );
}
