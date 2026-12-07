import {
  DeepSeekApiError,
  syncAllDeepSeekProviders,
  syncDeepSeekProvider,
} from "@/lib/providers/deepseek/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: "deepseek",
    syncOne: syncDeepSeekProvider,
    syncAll: syncAllDeepSeekProviders,
    emptyError:
      "No DeepSeek connection found. POST /api/providers/deepseek first.",
    isApiError: (err): err is DeepSeekApiError =>
      err instanceof DeepSeekApiError,
  });
}
