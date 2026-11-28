import { Suspense } from "react";

import { OverviewPanel } from "@/components/overview/overview-panel";

export default function Home({
  searchParams,
}: {
  searchParams: Promise<{
    provider?: string;
    project?: string;
    model?: string;
    groupBy?: string;
    month?: string;
    activityLimit?: string;
  }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-8">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading spend data…</p>
        }
      >
        <OverviewPanel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
