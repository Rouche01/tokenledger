import { Suspense } from "react";

import { AddProviderForm } from "@/components/connections/add-provider-form";

async function AddBody({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string }>;
}) {
  const sp = await searchParams;
  return <AddProviderForm initialProvider={sp.provider} />;
}

export default function AddProviderPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-muted/40 px-6 py-12">
          <p className="text-center text-sm text-muted-foreground">
            Loading…
          </p>
        </main>
      }
    >
      <AddBody searchParams={searchParams} />
    </Suspense>
  );
}
