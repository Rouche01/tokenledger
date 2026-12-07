import {
  FalApiError,
  syncAllFalProviders,
  syncFalProvider,
} from "@/lib/providers/fal/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: "fal",
    syncOne: syncFalProvider,
    syncAll: syncAllFalProviders,
    emptyError:
      "No Fal connection found. POST /api/providers/fal first (API key with billing:usage:read).",
    isApiError: (err): err is FalApiError => err instanceof FalApiError,
  });
}
