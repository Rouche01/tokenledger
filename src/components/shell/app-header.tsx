"use client";

import Link from "next/link";
import { BookOpen, Menu, Plug, Settings, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { AccountMenu } from "./account-menu";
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

/** Flowstep shared header — brand + nav · sync · Sync · Connect */
export function AppHeader() {
  const pathname = usePathname();
  const isAuthRoute =
    pathname === "/login" ||
    pathname === "/invite" ||
    pathname.startsWith("/invite/");
  const onGuide = pathname === "/guide" || pathname.startsWith("/guide/");
  const onOverview = pathname === "/";
  const onBudgets =
    pathname === "/budgets" || pathname.startsWith("/budgets/");
  const onConnections =
    pathname === "/connections" || pathname.startsWith("/connections/");
  const onSettings =
    pathname === "/settings" || pathname.startsWith("/settings/");
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isAuthRoute) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/meta/last-sync");
        if (!res.ok) return;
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
  }, [isAuthRoute]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const label = formatLastSync(lastSyncAt);

  function refreshLastSync() {
    void fetch("/api/meta/last-sync")
      .then((r) => r.json())
      .then((b) => setLastSyncAt(b.lastSyncAt ?? null))
      .catch(() => undefined);
  }

  if (isAuthRoute) {
    return null;
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 text-foreground"
          >
            <span className="flex size-6 shrink-0 items-center justify-center text-primary">
              <BookOpen className="size-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight">
              Tokenledger
            </span>
          </Link>
          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 border-l border-border pl-5 sm:flex"
          >
            <Link
              href="/"
              aria-current={onOverview ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-md px-2 text-xs font-medium",
                onOverview
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Overview
            </Link>
            <Link
              href="/budgets"
              aria-current={onBudgets ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-md px-2 text-xs font-medium",
                onBudgets
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Budgets
            </Link>
            <Link
              href="/guide"
              aria-current={onGuide ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-md px-2 text-xs font-medium",
                onGuide
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Guide
            </Link>
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {label.desktop}
          </span>
          <SyncAllButton onSynced={refreshLastSync} />
          <Link
            href="/connections"
            aria-label="Connect account"
            className="hidden h-8 flex-row items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent active:bg-muted sm:flex"
          >
            <Plug className="size-4 shrink-0" />
            <span>Connect</span>
          </Link>
          <AccountMenu />

          <div className="relative sm:hidden" ref={menuRef}>
            <button
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls={menuId}
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex size-8 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-accent active:bg-muted"
            >
              {menuOpen ? (
                <X className="size-4" />
              ) : (
                <Menu className="size-4" />
              )}
            </button>
            {menuOpen ? (
              <div
                id={menuId}
                role="menu"
                aria-label="Navigation"
                className="absolute right-0 top-full z-50 mt-2 w-52 overflow-hidden rounded-md border border-border bg-background py-1 shadow-lg"
              >
                <p className="px-3 py-2 text-[11px] text-muted-foreground">
                  {label.mobile}
                </p>
                <div className="mx-2 border-t border-border" />
                <Link
                  href="/"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  aria-current={onOverview ? "page" : undefined}
                  className={cn(
                    "flex items-center px-3 py-2.5 text-sm",
                    onOverview
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  Overview
                </Link>
                <Link
                  href="/budgets"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  aria-current={onBudgets ? "page" : undefined}
                  className={cn(
                    "flex items-center px-3 py-2.5 text-sm",
                    onBudgets
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  Budgets
                </Link>
                <Link
                  href="/guide"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  aria-current={onGuide ? "page" : undefined}
                  className={cn(
                    "flex items-center px-3 py-2.5 text-sm",
                    onGuide
                      ? "font-medium text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  Guide
                </Link>
                <Link
                  href="/connections"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  aria-current={onConnections ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2.5 text-sm",
                    onConnections
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <Plug className="size-3.5 shrink-0" />
                  Connect
                </Link>
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  aria-current={onSettings ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2.5 text-sm",
                    onSettings
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <Settings className="size-3.5 shrink-0" />
                  Settings
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
