"use client";

import Link from "next/link";
import { BookOpen, Plug } from "lucide-react";
import { useEffect, useState } from "react";

import { SyncAllButton } from "./sync-all-button";

function formatLastSync(atIso: string | null): {
  desktop: string;
  mobile: string;
} {
  if (!atIso) {
    return { desktop: "Never synced", mobile: "Never synced" };
  }
  const mins = Math.max(
    0,
    Math.round((Date.now() - new Date(atIso).getTime()) / 60_000),
  );
  if (mins < 1) {
    return { desktop: "Last synced just now", mobile: "Synced just now" };
  }
  if (mins === 1) {
    return { desktop: "Last synced 1 min ago", mobile: "Synced 1m ago" };
  }
  if (mins < 60) {
    return {
      desktop: `Last synced ${mins} min ago`,
      mobile: `Synced ${mins}m ago`,
    };
  }
  const hours = Math.round(mins / 60);
  if (hours < 48) {
    return {
      desktop: `Last synced ${hours}h ago`,
      mobile: `Synced ${hours}h ago`,
    };
  }
  const day = atIso.slice(0, 10);
  return { desktop: `Last synced ${day}`, mobile: `Synced ${day}` };
}

/** Flowstep shared tokenledger-header — logo · last sync · Sync · Connect */
export function AppHeader() {
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/meta/last-sync");
        const body = await res.json();
        if (!cancelled) setLastSyncAt(body.lastSyncAt ?? null);
      } catch {
        /* ignore */
      }
    }
    void load();
    const id = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const label = formatLastSync(lastSyncAt);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2 text-foreground"
          >
            <span className="flex size-6 shrink-0 items-center justify-center text-primary">
              <BookOpen className="size-4" />
            </span>
            <span className="truncate text-sm font-semibold tracking-tight">
              Tokenledger
            </span>
          </Link>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {label.desktop}
          </span>
          <span className="inline text-[11px] text-muted-foreground sm:hidden">
            {label.mobile}
          </span>
          <SyncAllButton
            onSynced={() => {
              void fetch("/api/meta/last-sync")
                .then((r) => r.json())
                .then((b) => setLastSyncAt(b.lastSyncAt ?? null))
                .catch(() => undefined);
            }}
          />
          <Link
            href="/connections"
            aria-label="Connect account"
            className="flex h-8 flex-row items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent active:bg-muted"
          >
            <Plug className="size-4 shrink-0" />
            <span className="hidden sm:inline">Connect</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
