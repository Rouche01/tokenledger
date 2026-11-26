import {
  getPrimaryAnthropicProvider,
  syncAllAnthropicProviders,
  upsertAnthropicConnection,
} from "../src/lib/providers/anthropic/sync";
import { runProviderCli } from "./sync-provider";

runProviderCli({
  slug: "anthropic",
  envKey: "ANTHROPIC_ADMIN_API_KEY",
  displayName: "Anthropic",
  getPrimary: getPrimaryAnthropicProvider,
  upsert: upsertAnthropicConnection,
  syncAll: syncAllAnthropicProviders,
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
