import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import {
  OPENROUTER_SLUG,
  upsertOpenRouterConnection,
} from "@/lib/providers/openrouter/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertOpenRouterConnection,
  });
}

export async function GET(req: Request) {
  return handleProviderStatus(
    (organizationId) => listKeyedProviders(OPENROUTER_SLUG, organizationId),
    req,
  );
}
