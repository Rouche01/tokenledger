import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import {
  getPrimaryAnthropicProvider,
  upsertAnthropicConnection,
} from "@/lib/providers/anthropic/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    getPrimary: getPrimaryAnthropicProvider,
    upsert: upsertAnthropicConnection,
  });
}

export async function GET() {
  return handleProviderStatus(getPrimaryAnthropicProvider);
}
