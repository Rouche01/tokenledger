import {
  getPrimaryOpenAIProvider,
  syncAllOpenAIProviders,
  upsertOpenAIConnection,
} from "../src/lib/providers/openai/sync";
import { runProviderCli } from "./sync-provider";

runProviderCli({
  slug: "openai",
  envKey: "OPENAI_ADMIN_API_KEY",
  displayName: "OpenAI",
  getPrimary: getPrimaryOpenAIProvider,
  upsert: upsertOpenAIConnection,
  syncAll: syncAllOpenAIProviders,
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
