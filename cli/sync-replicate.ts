import {
  getPrimaryReplicateProvider,
  syncAllReplicateProviders,
  upsertReplicateConnection,
} from "../src/lib/providers/replicate/sync";
import { runProviderCli } from "./sync-provider";

runProviderCli({
  slug: "replicate",
  envKey: "REPLICATE_API_TOKEN",
  displayName: "Replicate",
  getPrimary: getPrimaryReplicateProvider,
  upsert: upsertReplicateConnection,
  syncAll: syncAllReplicateProviders,
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
