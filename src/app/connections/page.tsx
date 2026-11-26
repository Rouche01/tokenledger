import { Suspense } from "react";

import { ConnectionsView } from "@/components/connections/connections-view";

export default function ConnectionsPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-10">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading connections…</p>
        }
      >
        <ConnectionsView />
      </Suspense>
    </main>
  );
}
