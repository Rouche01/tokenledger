import {
  handleProviderConnect,
  handleProviderStatus,
} from "@/lib/providers/connect-route";
import { listKeyedProviders } from "@/lib/providers/shared";
import {
  DEEPSEEK_SLUG,
  upsertDeepSeekConnection,
} from "@/lib/providers/deepseek/sync";

export async function POST(req: Request) {
  return handleProviderConnect({
    req,
    upsert: upsertDeepSeekConnection,
  });
}

export async function GET() {
  return handleProviderStatus(() => listKeyedProviders(DEEPSEEK_SLUG));
}
