/**
 * Sync OpenRouter from the encrypted DB connection (dashboard / API).
 *
 *   npm run sync:openrouter
 *
 * One-shot bootstrap from env (does not run on every sync):
 *
 *   OPENROUTER_API_KEY=sk-or-... npm run sync:openrouter -- --from-env
 */
import {
  getDefaultOrganizationId,
  resolveOrganizationIdBySlug,
} from "../src/lib/auth/org";
import { encryptSecret } from "../src/lib/crypto";
import {
  getPrimaryOpenRouterProvider,
  syncAllOpenRouterProviders,
  upsertOpenRouterConnection,
} from "../src/lib/providers/openrouter/sync";

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name);
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i === -1) return undefined;
  return process.argv[i + 1];
}

async function main() {
  const fromEnv = hasFlag("--from-env");
  const envKey = process.env.OPENROUTER_API_KEY?.trim();
  const orgSlug = arg("--org");
  const organizationId = orgSlug
    ? resolveOrganizationIdBySlug(orgSlug)
    : getDefaultOrganizationId();
  const provider = getPrimaryOpenRouterProvider(organizationId);
  const keyLabel =
    arg("--key-label") ??
    process.env.TOKENLEDGER_DEFAULT_PROJECT ??
    "jobsync";

  if (fromEnv) {
    if (!envKey) {
      console.error(
        "--from-env requires OPENROUTER_API_KEY in the environment (e.g. via .env).",
      );
      process.exitCode = 1;
      return;
    }
    const row = upsertOpenRouterConnection({
      organizationId,
      encryptedApiKey: encryptSecret(envKey),
      keyLabel,
      defaultTags: {
        source: "provider_sync",
        project: keyLabel,
      },
    });
    console.log(
      `Seeded OpenRouter from env → provider id=${row.id} keyLabel=${row.keyLabel} (key stored encrypted in SQLite).`,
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

  const results = await syncAllOpenRouterProviders(organizationId);
  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
