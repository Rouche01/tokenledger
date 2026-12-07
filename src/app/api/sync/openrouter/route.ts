import { OpenRouterApiError } from "@/lib/providers/openrouter/client";
import {
  OPENROUTER_SLUG,
  syncAllOpenRouterProviders,
  syncOpenRouterProvider,
} from "@/lib/providers/openrouter/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

/** POST — pull OpenRouter key usage / activity / balance into SQLite. */
export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: OPENROUTER_SLUG,
    syncOne: syncOpenRouterProvider,
    syncAll: syncAllOpenRouterProviders,
    emptyError:
      "No OpenRouter connection found. POST /api/providers/openrouter first.",
    isApiError: (err): err is OpenRouterApiError =>
      err instanceof OpenRouterApiError,
  });
}
