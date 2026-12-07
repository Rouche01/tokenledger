import {
  getPrimaryJinaProvider,
  syncAllJinaProviders,
  upsertJinaConnection,
} from "../src/lib/providers/jina/sync";
import { runProviderCli } from "./sync-provider";

runProviderCli({
  slug: "jina",
  envKey: "JINA_API_KEY",
  displayName: "Jina",
  getPrimary: getPrimaryJinaProvider,
  upsert: upsertJinaConnection,
  syncAll: syncAllJinaProviders,
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
