"use client";

import { ConnectProviderForm } from "./connect-provider-form";

/** OpenRouter uses the shared multi-key connect form. */
export function ConnectOpenRouterForm({
  mode = "connect",
  defaultKeyLabel = "jobsync",
  lockKeyLabel = false,
}: {
  mode?: "connect" | "replace" | "add";
  defaultKeyLabel?: string;
  lockKeyLabel?: boolean;
}) {
  return (
    <ConnectProviderForm
      slug="openrouter"
      label="OpenRouter"
      placeholder="sk-or-v1-… or management key"
      hint="Use a distinct key label per project (e.g. jobsync, stylens). Management keys get per-model activity."
      mode={mode}
      defaultKeyLabel={defaultKeyLabel}
      lockKeyLabel={lockKeyLabel}
    />
  );
}
