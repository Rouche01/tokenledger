import {
  AnthropicApiError,
  syncAllAnthropicProviders,
  syncAnthropicProvider,
} from "@/lib/providers/anthropic/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: "anthropic",
    syncOne: syncAnthropicProvider,
    syncAll: syncAllAnthropicProviders,
    emptyError:
      "No Anthropic connection found. POST /api/providers/anthropic first (Admin API key).",
    isApiError: (err): err is AnthropicApiError =>
      err instanceof AnthropicApiError,
  });
}
