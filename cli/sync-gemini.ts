import {
  getPrimaryGeminiProvider,
  syncAllGeminiProviders,
  upsertGeminiConnection,
} from "../src/lib/providers/gemini/sync";
import { runProviderCli } from "./sync-provider";

runProviderCli({
  slug: "gemini",
  envKey: "GEMINI_API_KEY",
  displayName: "Gemini",
  getPrimary: getPrimaryGeminiProvider,
  upsert: upsertGeminiConnection,
  syncAll: syncAllGeminiProviders,
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
