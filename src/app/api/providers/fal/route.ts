import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import {
  FAL_SLUG,
  upsertFalConnection,
} from "@/lib/providers/fal/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertFalConnection,
  });
}

export async function GET(req: Request) {
  return handleProviderStatus(
    (organizationId) => listKeyedProviders(FAL_SLUG, organizationId),
    req,
  );
}
