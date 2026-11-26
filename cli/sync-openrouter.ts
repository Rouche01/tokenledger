/**
 * Sync OpenRouter from the encrypted DB connection (dashboard / API).
 *
 *   npm run sync:openrouter
 *
 * One-shot bootstrap from env (does not run on every sync):
 *
 *   OPENROUTER_API_KEY=sk-or-... npm run sync:openrouter -- --from-env
 */
import { encryptSecret } from "../src/lib/crypto";
import {
  getPrimaryOpenRouterProvider,
  syncAllOpenRouterProviders,
  upsertOpenRouterConnection,
} from "../src/lib/providers/openrouter/sync";

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name);
}

async function main() {
  const fromEnv = hasFlag("--from-env");
  const envKey = process.env.OPENROUTER_API_KEY?.trim();
  const provider = getPrimaryOpenRouterProvider();

  if (fromEnv) {
    if (!envKey) {
      console.error(
        "--from-env requires OPENROUTER_API_KEY in the environment (e.g. via .env).",
      );
      process.exitCode = 1;
      return;
    }
    const row = upsertOpenRouterConnection({
      encryptedApiKey: encryptSecret(envKey),
      defaultTags: {
        source: "provider_sync",
        project: process.env.TOKENLEDGER_DEFAULT_PROJECT ?? "jobsync",
      },
    });
    console.log(
      `Seeded OpenRouter from env → provider id=${row.id} (key stored encrypted in SQLite).`,
    );
  } else if (envKey && !provider?.encryptedApiKey) {
    console.error(
      [
        "No OpenRouter connection in the database.",
        "Connect via the dashboard/API, or one-shot seed:",
        "  OPENROUTER_API_KEY=sk-or-... npm run sync:openrouter -- --from-env",
        "OPENROUTER_API_KEY is set but ignored without --from-env.",
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  } else if (!provider?.encryptedApiKey) {
    console.error(
      [
        "No OpenRouter connection in the database.",
        "Connect via POST /api/providers/openrouter (dashboard), or:",
        "  OPENROUTER_API_KEY=sk-or-... npm run sync:openrouter -- --from-env",
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  } else if (envKey) {
    console.log(
      "Using encrypted DB connection (OPENROUTER_API_KEY present but ignored without --from-env).",
    );
  }

  const results = await syncAllOpenRouterProviders();
  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
