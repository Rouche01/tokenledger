"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

const TOC = [
  { id: "get-started", label: "Get started" },
  { id: "connect-providers", label: "Connect providers" },
  { id: "sync-ingest", label: "Sync & ingest" },
  { id: "prepaid-balances", label: "Prepaid balances" },
  { id: "reading-overview", label: "Reading Overview" },
  { id: "alerts", label: "Alerts" },
  { id: "workspaces", label: "Access & workspaces" },
] as const;

export function GuideToc({
  variant = "sidebar",
}: {
  variant?: "sidebar" | "chips";
}) {
  const [active, setActive] = useState<string>(TOC[0].id);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ left: false, right: false });

  useEffect(() => {
    const nodes = TOC.map((t) => document.getElementById(t.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (nodes.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              (a.target as HTMLElement).offsetTop -
              (b.target as HTMLElement).offsetTop,
          );
        if (visible[0]?.target?.id) setActive(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -60% 0px", threshold: [0, 0.25, 0.5] },
    );
    for (const n of nodes) observer.observe(n);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (variant !== "chips") return;
    const el = scrollerRef.current;
    if (!el) return;

    function updateOverflow() {
      if (!el) return;
      const max = el.scrollWidth - el.clientWidth;
      setOverflow({
        left: el.scrollLeft > 2,
        right: max > 2 && el.scrollLeft < max - 2,
      });
    }

    updateOverflow();
    el.addEventListener("scroll", updateOverflow, { passive: true });
    const ro = new ResizeObserver(updateOverflow);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", updateOverflow);
      ro.disconnect();
    };
  }, [variant]);

  useEffect(() => {
    if (variant !== "chips") return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const link = scroller.querySelector<HTMLElement>(
      `[data-toc-id="${active}"]`,
    );
    link?.scrollIntoView({
      behavior: "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [active, variant]);

  if (variant === "chips") {
    return (
      <nav aria-label="Guide sections" className="relative">
        <div
          ref={scrollerRef}
          className={cn(
            "flex gap-5 overflow-x-auto border-b border-border pb-3",
            "[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden",
          )}
        >
          {TOC.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              data-toc-id={item.id}
              className={cn(
                "shrink-0 text-sm whitespace-nowrap transition-colors",
                active === item.id
                  ? "font-medium text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </a>
          ))}
        </div>
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background to-transparent transition-opacity",
            overflow.left ? "opacity-100" : "opacity-0",
          )}
        />
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent transition-opacity",
            overflow.right ? "opacity-100" : "opacity-0",
          )}
        />
      </nav>
    );
  }

  return (
    <nav
      aria-label="Table of contents"
      className="h-fit border-l border-border md:sticky md:top-20"
    >
      <div className="flex flex-col">
        {TOC.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className={cn(
              "border-l-2 py-2 pl-4 text-sm",
              active === item.id
                ? "border-primary font-medium text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
