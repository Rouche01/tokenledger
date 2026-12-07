import {
  GeminiApiError,
  syncAllGeminiProviders,
  syncGeminiProvider,
} from "@/lib/providers/gemini/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: "gemini",
    syncOne: syncGeminiProvider,
    syncAll: syncAllGeminiProviders,
    emptyError:
      "No Gemini connection found. POST /api/providers/gemini first.",
    isApiError: (err): err is GeminiApiError => err instanceof GeminiApiError,
  });
}
