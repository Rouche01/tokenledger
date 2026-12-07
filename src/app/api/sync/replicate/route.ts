import {
  ReplicateApiError,
  syncAllReplicateProviders,
  syncReplicateProvider,
} from "@/lib/providers/replicate/sync";
import { handleProviderSync } from "@/lib/providers/sync-route";

export async function POST(req: Request) {
  return handleProviderSync({
    req,
    slug: "replicate",
    syncOne: syncReplicateProvider,
    syncAll: syncAllReplicateProviders,
    emptyError:
      "No Replicate connection found. POST /api/providers/replicate first.",
    isApiError: (err): err is ReplicateApiError =>
      err instanceof ReplicateApiError,
  });
}
