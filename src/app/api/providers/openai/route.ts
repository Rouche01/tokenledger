import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import {
  OPENAI_SLUG,
  upsertOpenAIConnection,
} from "@/lib/providers/openai/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertOpenAIConnection,
  });
}

export async function GET() {
  return handleProviderStatus(() => listKeyedProviders(OPENAI_SLUG));
}
