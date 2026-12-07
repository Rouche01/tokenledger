import {
  getPrimaryDeepSeekProvider,
  syncAllDeepSeekProviders,
  upsertDeepSeekConnection,
} from "../src/lib/providers/deepseek/sync";
import { runProviderCli } from "./sync-provider";

runProviderCli({
  slug: "deepseek",
  envKey: "DEEPSEEK_API_KEY",
  displayName: "DeepSeek",
  getPrimary: getPrimaryDeepSeekProvider,
  upsert: upsertDeepSeekConnection,
  syncAll: syncAllDeepSeekProviders,
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
