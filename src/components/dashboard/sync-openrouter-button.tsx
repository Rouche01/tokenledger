"use client";

import { SyncProviderButton } from "./sync-provider-button";

export function SyncOpenRouterButton({
  providerId,
  disabled,
}: {
  providerId?: number;
  disabled?: boolean;
}) {
  return (
    <SyncProviderButton
      slug="openrouter"
      label="OpenRouter"
      providerId={providerId}
      disabled={disabled}
    />
  );
}
