import { Suspense } from "react";

import { DashboardPanel } from "@/components/dashboard/dashboard-panel";

export default function Home({
  searchParams,
}: {
  searchParams: Promise<{
    provider?: string;
    project?: string;
    model?: string;
    groupBy?: string;
  }>;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-10 flex flex-col gap-2 border-b border-ink/10 pb-6">
        <p className="text-xs font-medium tracking-[0.2em] text-accent-deep uppercase">
          Tokenledger
        </p>
        <h1 className="font-display text-3xl tracking-tight text-ink sm:text-4xl">
          Spend at a glance
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-ink-muted">
          Multi-provider AI costs, tagged by project. Connect keys in the
          dashboard — they stay encrypted in local SQLite.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-ink-muted">Loading spend data…</p>}
      >
        <DashboardPanel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
