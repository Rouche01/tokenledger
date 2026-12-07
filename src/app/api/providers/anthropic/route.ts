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

export async function GET(req: Request) {
  return handleProviderStatus(
    (organizationId) => listKeyedProviders(ANTHROPIC_SLUG, organizationId),
    req,
  );
}
