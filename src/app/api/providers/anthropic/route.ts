import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import {
  ANTHROPIC_SLUG,
  upsertAnthropicConnection,
} from "@/lib/providers/anthropic/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertAnthropicConnection,
  });
}

export async function GET() {
  return handleProviderStatus(() => listKeyedProviders(ANTHROPIC_SLUG));
}
