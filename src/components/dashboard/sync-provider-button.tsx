"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function SyncProviderButton({
  slug,
  label,
  disabled,
}: {
  slug: string;
  label: string;
  disabled?: boolean;
}) {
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
      const res = await fetch(`/api/sync/${slug}`, { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? `Sync failed (${res.status})`);
        return;
      }
      const first = body.results?.[0] as
        | {
            costRows?: number;
            daysSynced?: number;
            totalUsd?: number;
            modelCount?: number;
            mode?: string;
            note?: string;
            activityRows?: number;
            usageDaily?: number;
            balanceUsd?: number | null;
          }
        | undefined;
      if (first) {
        if (first.mode === "key_check_only") {
          setOk(`Verified — ${first.modelCount ?? 0} models listed`);
          setHint(first.note ?? null);
        } else if (first.costRows != null) {
          setOk(
            `Synced — ${first.costRows} cost rows` +
              (first.daysSynced != null ? ` · ${first.daysSynced} days` : "") +
              (first.totalUsd != null
                ? ` · $${Number(first.totalUsd).toFixed(2)}`
                : ""),
          );
        } else {
          setOk("Synced");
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
        {pending ? "Syncing…" : `Sync ${label}`}
      </button>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {ok ? <p className="text-sm text-accent-deep">{ok}</p> : null}
      {hint ? <p className="max-w-md text-sm text-ink-muted">{hint}</p> : null}
    </div>
  );
}
