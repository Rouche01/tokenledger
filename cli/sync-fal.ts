import {
  getPrimaryFalProvider,
  syncAllFalProviders,
  upsertFalConnection,
} from "../src/lib/providers/fal/sync";
import { runProviderCli } from "./sync-provider";

runProviderCli({
  slug: "fal",
  envKey: "FAL_KEY",
  displayName: "Fal",
  getPrimary: getPrimaryFalProvider,
  upsert: upsertFalConnection,
  syncAll: syncAllFalProviders,
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
