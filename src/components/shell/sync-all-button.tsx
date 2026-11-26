"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function SyncAllButton({ onSynced }: { onSynced?: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function onSync() {
    setError(null);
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
    }
  }

  return (
    <div className="relative flex flex-col items-end">
      <button
        type="button"
        aria-label="Sync now"
        onClick={onSync}
        disabled={pending}
        className="flex h-8 flex-row items-center gap-2 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 active:bg-primary/80 disabled:opacity-40"
      >
        <RefreshCw className={`size-4 shrink-0 ${pending ? "animate-spin" : ""}`} />
        <span>{pending ? "Syncing…" : "Sync"}</span>
      </button>
      {error ? (
        <p className="absolute top-full right-0 z-10 mt-1 max-w-56 text-right text-[11px] text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
