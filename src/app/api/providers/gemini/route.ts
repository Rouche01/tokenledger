import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import {
  GEMINI_SLUG,
  upsertGeminiConnection,
} from "@/lib/providers/gemini/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertGeminiConnection,
  });
}

export async function GET(req: Request) {
  return handleProviderStatus(
    (organizationId) => listKeyedProviders(GEMINI_SLUG, organizationId),
    req,
  );
}
