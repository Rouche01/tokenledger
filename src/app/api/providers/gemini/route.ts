import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import {
  getPrimaryGeminiProvider,
  upsertGeminiConnection,
} from "@/lib/providers/gemini/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    getPrimary: getPrimaryGeminiProvider,
    upsert: upsertGeminiConnection,
  });
}

export async function GET() {
  return handleProviderStatus(getPrimaryGeminiProvider);
}
