"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function SyncAllButton({ onSynced }: { onSynced?: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = syncing || pending;

  async function onSync() {
    if (busy) return;
    setError(null);
    setSyncing(true);
    try {
      const res = await fetch("/api/sync/all", { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Sync failed");
        return;
      }
      if (Array.isArray(body.errors) && body.errors.length > 0) {
        setError(body.errors.join("; "));
      }
      onSynced?.();
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="relative flex flex-col items-end">
      <button
        type="button"
        aria-label={busy ? "Syncing" : "Sync now"}
        aria-busy={busy}
        onClick={() => void onSync()}
        disabled={busy}
        className="flex h-8 flex-row items-center gap-2 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 active:bg-primary/80 disabled:opacity-70"
      >
        <RefreshCw
          className={`size-4 shrink-0 ${busy ? "animate-spin" : ""}`}
        />
        <span>{busy ? "Syncing…" : "Sync"}</span>
      </button>
      {error ? (
        <p className="absolute top-full right-0 z-10 mt-1 max-w-56 text-right text-[11px] text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
