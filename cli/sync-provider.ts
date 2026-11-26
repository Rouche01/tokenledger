/**
 * Generic one-provider sync CLI used by npm scripts.
 *
 *   npm run sync:openai
 *   OPENAI_ADMIN_API_KEY=sk-... npm run sync:openai -- --from-env
 */
import { encryptSecret } from "../src/lib/crypto";

type ProviderCli = {
  slug: string;
  envKey: string;
  displayName: string;
  getPrimary: () => { encryptedApiKey: string | null } | undefined;
  upsert: (input: {
    encryptedApiKey: string;
    defaultTags?: { source: string; project: string };
  }) => { id: number };
  syncAll: () => Promise<unknown[]>;
};

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name);
}

export async function runProviderCli(cfg: ProviderCli) {
  const fromEnv = hasFlag("--from-env");
  const envKey = process.env[cfg.envKey]?.trim();
  const provider = cfg.getPrimary();

  if (fromEnv) {
    if (!envKey) {
      console.error(
        `--from-env requires ${cfg.envKey} in the environment (e.g. via .env).`,
      );
      process.exitCode = 1;
      return;
    }
    const row = cfg.upsert({
      encryptedApiKey: encryptSecret(envKey),
      defaultTags: {
        source: "provider_sync",
        project: process.env.TOKENLEDGER_DEFAULT_PROJECT ?? "jobsync",
      },
    });
    console.log(
      `Seeded ${cfg.displayName} from env → provider id=${row.id} (key stored encrypted in SQLite).`,
    );
  } else if (envKey && !provider?.encryptedApiKey) {
    console.error(
      [
        `No ${cfg.displayName} connection in the database.`,
        "Connect via the dashboard/API, or one-shot seed:",
        `  ${cfg.envKey}=… npm run sync:${cfg.slug} -- --from-env`,
        `${cfg.envKey} is set but ignored without --from-env.`,
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  } else if (!provider?.encryptedApiKey) {
    console.error(
      [
        `No ${cfg.displayName} connection in the database.`,
        `Connect via POST /api/providers/${cfg.slug}, or:`,
        `  ${cfg.envKey}=… npm run sync:${cfg.slug} -- --from-env`,
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  } else if (envKey) {
    console.log(
      `Using encrypted DB connection (${cfg.envKey} present but ignored without --from-env).`,
    );
  }

  const results = await cfg.syncAll();
  console.log(JSON.stringify(results, null, 2));
}
