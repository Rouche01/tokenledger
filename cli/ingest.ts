/**
 * Log a tagged usage event into SQLite (no server required).
 *
 *   npm run ingest -- --provider ollama --model llama3.2 --project voltmem --cost 0
 *   npm run ingest -- --provider anthropic --model claude-sonnet-4 --project stylens \
 *     --input-tokens 1200 --output-tokens 400 --agent style-analysis
 *
 * Or POST JSON lines / a file to the running API:
 *
 *   npm run ingest -- --http --provider ollama --model llama3 --cost 0
 */
import { resolveOrganizationIdBySlug } from "../src/lib/auth/org";
import { ingestEvent } from "../src/lib/ingest/ingest";
import { UNIT_TYPES, type UnitType } from "../src/db/schema";

function flag(name: string): boolean {
  return process.argv.slice(2).includes(name);
}

function arg(name: string): string | undefined {
  const argv = process.argv.slice(2);
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const i = argv.indexOf(name);
  if (i >= 0 && argv[i + 1] && !argv[i + 1]!.startsWith("--")) {
    return argv[i + 1];
  }
  return undefined;
}

function num(name: string): number | undefined {
  const v = arg(name);
  if (v == null || v === "") return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid number for ${name}: ${v}`);
  }
  return n;
}

function usage(): never {
  console.error(`Usage:
  npm run ingest -- --provider <slug> [options]

Options:
  --model <name>
  --cost <usd>              (optional; estimated from tokens if omitted)
  --input-tokens <n>
  --output-tokens <n>
  --units <n>
  --unit-type <${UNIT_TYPES.join("|")}>
  --project <jobsync|stylens|relay-os|voltmem|…>
  --source <cli|agent|smoke|…>  (default: cli; use smoke for fixtures)
  --smoke                   shorthand for --source smoke (hidden from dashboards)
  --agent <name>
  --feature <name>
  --team <name>
  --customer <name>
  --external-id <id>        (idempotent upsert)
  --key-label <label>       (match provider connection defaults)
  --occurred-at <ISO>
  --org <slug>              (target organization slug for direct SQLite ingest)
  --http                    POST to TOKENLEDGER_URL (org resolved from TOKENLEDGER_INGEST_SECRET)
`);
  process.exit(1);
}

async function main() {
  if (flag("--help") || flag("-h")) usage();

  const provider = arg("--provider");
  if (!provider) usage();

  const unitTypeRaw = arg("--unit-type");
  const unitType =
    unitTypeRaw && (UNIT_TYPES as readonly string[]).includes(unitTypeRaw)
      ? (unitTypeRaw as UnitType)
      : undefined;

  const event = {
    provider: provider!,
    model: arg("--model") ?? null,
    costUsd: num("--cost") ?? null,
    inputTokens: num("--input-tokens") ?? null,
    outputTokens: num("--output-tokens") ?? null,
    units: num("--units") ?? null,
    unitType,
    externalId: arg("--external-id") ?? null,
    keyLabel: arg("--key-label") ?? null,
    project: arg("--project") ?? null,
    source: flag("--smoke") ? "smoke" : (arg("--source") ?? "cli"),
    agent: arg("--agent") ?? null,
    feature: arg("--feature") ?? null,
    team: arg("--team") ?? null,
    customer: arg("--customer") ?? null,
    occurredAt: arg("--occurred-at") ?? null,
  };

  if (flag("--http")) {
    const base =
      process.env.TOKENLEDGER_URL?.replace(/\/$/, "") ??
      "http://127.0.0.1:3000";
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    const secret = process.env.TOKENLEDGER_INGEST_SECRET?.trim();
    if (secret) headers.authorization = `Bearer ${secret}`;

    const res = await fetch(`${base}/api/ingest`, {
      method: "POST",
      headers,
      body: JSON.stringify(event),
    });
    const body = await res.json();
    if (!res.ok) {
      console.error(body);
      process.exitCode = 1;
      return;
    }
    console.log(JSON.stringify(body, null, 2));
    return;
  }

  const orgSlug = arg("--org");
  let organizationId: string | undefined;
  if (orgSlug) {
    const resolved = resolveOrganizationIdBySlug(orgSlug);
    if (!resolved) {
      console.error(`Unknown organization slug: ${orgSlug}`);
      process.exitCode = 1;
      return;
    }
    organizationId = resolved;
  }

  const result = ingestEvent({ ...event, organizationId });
  console.log(JSON.stringify({ ok: true, result }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
