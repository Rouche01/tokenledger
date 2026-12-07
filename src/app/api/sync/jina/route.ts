import {
  JinaApiError,
  syncAllJinaProviders,
  syncJinaProvider,
} from "@/lib/providers/jina/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: "jina",
    syncOne: syncJinaProvider,
    syncAll: syncAllJinaProviders,
    emptyError: "No Jina connection found. POST /api/providers/jina first.",
    isApiError: (err): err is JinaApiError => err instanceof JinaApiError,
  });
}
