import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import {
  REPLICATE_SLUG,
  upsertReplicateConnection,
} from "@/lib/providers/replicate/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertReplicateConnection,
  });
}

export async function GET() {
  return handleProviderStatus(() => listKeyedProviders(REPLICATE_SLUG));
}
