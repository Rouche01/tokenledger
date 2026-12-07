import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingsView } from "@/components/settings/settings-view";

export const metadata: Metadata = {
  title: "Settings · Tokenledger",
};

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-8">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading settings…</p>
        }
      >
        <SettingsView />
      </Suspense>
    </main>
  );
}
