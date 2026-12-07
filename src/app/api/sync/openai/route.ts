import {
  OpenAIApiError,
  syncAllOpenAIProviders,
  syncOpenAIProvider,
} from "@/lib/providers/openai/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: "openai",
    syncOne: syncOpenAIProvider,
    syncAll: syncAllOpenAIProviders,
    emptyError:
      "No OpenAI connection found. POST /api/providers/openai first (Admin API key).",
    isApiError: (err): err is OpenAIApiError => err instanceof OpenAIApiError,
  });
}
