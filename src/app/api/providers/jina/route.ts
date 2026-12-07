import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import { JINA_SLUG, upsertJinaConnection } from "@/lib/providers/jina/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertJinaConnection,
  });
}

export async function GET(req: Request) {
  return handleProviderStatus(
    (organizationId) => listKeyedProviders(JINA_SLUG, organizationId),
    req,
  );
}
