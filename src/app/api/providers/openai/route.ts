import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import {
  getPrimaryOpenAIProvider,
  upsertOpenAIConnection,
} from "@/lib/providers/openai/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    getPrimary: getPrimaryOpenAIProvider,
    upsert: upsertOpenAIConnection,
  });
}

export async function GET() {
  return handleProviderStatus(getPrimaryOpenAIProvider);
}
