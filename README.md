# Tokenledger

Local-first multi-provider AI spend tracker. Connect OpenRouter, OpenAI, Anthropic, Fal, and Gemini; sync usage into SQLite; tag project spend; set budgets and wallet alerts.

Runs on your machine. API keys stay encrypted at rest. After setup, open **Guide** in the app (`/guide`) for key types, sync, prepaid balances, and reading Overview.

## Setup

Requires **Node 26** (Active LTS). With nvm:

```bash
nvm install
nvm use
cp .env.example .env
# set TOKENLEDGER_MASTER_KEY and BETTER_AUTH_SECRET to long random strings
npm install
npm run db:migrate
npm run auth:bootstrap-owner -- --email you@example.com --password 'change-me-now'
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000), sign in → **Connect** a provider → **Sync**.

## Hosted (Docker)

Production packaging lives in `Dockerfile` and `docker-compose.yml`. The container listens on `0.0.0.0:3000`, publishes **only** `127.0.0.1:8081`, stores SQLite on the `./data` volume, and runs Drizzle migrations on start.

```bash
cp .env.production.example .env
# keep the existing TOKENLEDGER_MASTER_KEY if you are migrating a local DB
docker compose build
docker compose up -d
curl -sI http://127.0.0.1:8081/login
```

Caddy, SQLite copy, and the systemd cron timer are host cutover steps, not part of the image build. Hosted systemd runs [`cron-sync.sh`](cron-sync.sh), which loads `/opt/tokenledger/.env` and POSTs `http://127.0.0.1:8081/api/cron/sync`. Local `npm start` still binds `127.0.0.1`.

`BETTER_AUTH_URL` is the canonical dashboard origin. If the same app is also served on another hostname, set `BETTER_AUTH_TRUSTED_ORIGINS` to the extra origins, comma-separated. After `https://tokenledger.theemate.com` is live, keep `https://tokenledger.hsv` in that list so the private dashboard can still sign in.

## Access & workspaces (invite-only multi-tenant)

Tokenledger uses **Better Auth** with **invite-only multi-tenant organizations** — public self-serve registration is disabled (ready for public signup later without schema rework).

- **Bootstrap first owner:** `npm run auth:bootstrap-owner -- --email … --password …` creates the initial owner, default organization (`Personal` / `personal`), and owner membership.
- **Invite teammates:** Owners and admins create 7-day invite links under **Account menu → Settings → Team & Invites** (`/settings`). Share `/invite/<token>` directly so the recipient can set a password and join the workspace.
- **Org isolation:** Providers, usage events, balances, budgets, alert rules, alert deliveries, and per-org ingest secrets are strictly scoped by `organizationId`.
- **Sign out:** Available in the top-right account menu.

## Provider keys

Keys are stored **encrypted in SQLite** (dashboard / API). Only `TOKENLEDGER_MASTER_KEY` belongs in `.env`.

| Provider | Key type | Sync |
|----------|----------|------|
| **OpenRouter** | Normal or management key | Usage + credits; management key unlocks per-model `/activity` |
| **OpenAI** | **Admin** API key (`sk-admin…`, `api.usage.read`) | Org costs (recent window, by line item) |
| **Anthropic** | **Admin** API key (`sk-ant-admin…`) | Cost report + messages usage tokens; no public remaining-balance API |
| **Fal** | Key with **BILLING** preset (`billing:usage:read`) | Billing events + prepaid wallet |
| **Gemini** | AI Studio / Gemini API key | Verifies key only — **no usage API**; spend via tagged ingest |

**Prepaid wallets:** OpenRouter and Fal balances come from sync. For Anthropic and OpenAI, use **Set balance** / **Record top-up** on Connections (seed minus spend).

### Multi-key connections

Each connection is `(slug, keyLabel)` — e.g. two OpenRouter keys for `jobsync` and `stylens`. Connect does **not** delete sibling keys. Sync without a body syncs **all** keys for that provider; pass `{ "providerId": N }` to sync one.

### Connect (dashboard or curl)

```bash
curl -s -X POST http://127.0.0.1:3000/api/providers/openrouter \
  -H 'content-type: application/json' \
  -d '{"apiKey":"sk-or-v1-...","keyLabel":"jobsync","defaultTags":{"project":"jobsync","source":"provider_sync"}}'

curl -s -X POST http://127.0.0.1:3000/api/providers/openrouter \
  -H 'content-type: application/json' \
  -d '{"apiKey":"sk-or-v1-...","keyLabel":"stylens","defaultTags":{"project":"stylens","source":"provider_sync"}}'

curl -s -X POST http://127.0.0.1:3000/api/providers/openai \
  -H 'content-type: application/json' \
  -d '{"apiKey":"sk-admin-...","keyLabel":"jobsync","defaultTags":{"project":"jobsync","source":"provider_sync"}}'

curl -s -X POST http://127.0.0.1:3000/api/providers/anthropic \
  -H 'content-type: application/json' \
  -d '{"apiKey":"sk-ant-admin01-...","keyLabel":"stylens","defaultTags":{"project":"stylens","source":"provider_sync"}}'

curl -s -X POST http://127.0.0.1:3000/api/providers/gemini \
  -H 'content-type: application/json' \
  -d '{"apiKey":"AIza...","keyLabel":"jobsync","defaultTags":{"project":"jobsync","source":"provider_sync"}}'

curl -s -X POST http://127.0.0.1:3000/api/providers/fal \
  -H 'content-type: application/json' \
  -d '{"apiKey":"YOUR_FAL_KEY","keyLabel":"stylens","defaultTags":{"project":"stylens","source":"provider_sync"}}'
```

### Sync

```bash
curl -s -X POST http://127.0.0.1:3000/api/sync/openrouter
curl -s -X POST http://127.0.0.1:3000/api/sync/openai -H 'content-type: application/json' -d '{"providerId":1}'
# or
npm run sync:openrouter
npm run sync:openai
npm run sync:anthropic
npm run sync:gemini
npm run sync:replicate
npm run sync:jina
npm run sync:deepseek
npm run sync:fal
```

### One-shot seed from env

```bash
OPENROUTER_API_KEY=sk-or-v1-... npm run sync:openrouter -- --from-env --key-label jobsync
OPENAI_ADMIN_API_KEY=sk-admin-... npm run sync:openai -- --from-env --key-label jobsync
ANTHROPIC_ADMIN_API_KEY=sk-ant-admin01-... npm run sync:anthropic -- --from-env --key-label stylens
GEMINI_API_KEY=AIza... npm run sync:gemini -- --from-env --key-label jobsync
REPLICATE_API_TOKEN=r8_... npm run sync:replicate -- --from-env --key-label stylens
JINA_API_KEY=jina_... npm run sync:jina -- --from-env --key-label stylens
DEEPSEEK_API_KEY=sk-... npm run sync:deepseek -- --from-env --key-label jobsync
FAL_KEY=... npm run sync:fal -- --from-env --key-label stylens
```

## Tagged ingest (CLI + API)

Canonical field list / soft-enable rules (shared with Guide + MCP): `src/lib/ingest/contract.ts` (`getIngestContract()`, `formatIngestContractMarkdown()`).

For agents/scripts when provider sync has no tags (Ollama, local tools, custom wrappers):

```bash
# Write straight to SQLite (server not required)
npm run ingest -- --provider ollama --model llama3.2 --project voltmem --cost 0
npm run ingest -- --provider anthropic --model claude-sonnet-4 --project stylens \
  --input-tokens 1200 --output-tokens 400 --agent style-analysis --feature tryon

# Or POST to the running app
curl -s -X POST http://127.0.0.1:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{"provider":"ollama","model":"llama3.2","project":"voltmem","costUsd":0,"source":"agent"}'

# Batch
curl -s -X POST http://127.0.0.1:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{"events":[{"provider":"fal","model":"fal-ai/…","project":"stylens","feature":"segment","unitType":"image","units":1,"costUsd":0.02}]}'
```

Project presets: `jobsync`, `stylens`, `relay-os`, `voltmem`. If a matching provider connection exists, its `defaultTags` merge in. Omit `costUsd` to estimate from public list rates when model + tokens/units are known (chat, common embeds, DALL·E / gpt-image); otherwise stores `0` (unknown — not free). Prefer an explicit `costUsd` whenever the provider reports one. Generate a **per-organization ingest secret** on **Settings → Ingest Secret** and set it as `TOKENLEDGER_INGEST_SECRET` on consuming apps — events automatically route to that organization. (Global `TOKENLEDGER_INGEST_SECRET` in `.env` or open ingest is a single-org local-dev fallback only and is disabled whenever 2+ orgs exist.) Direct SQLite CLI ingest also accepts `--org <slug>`.

## Hybrid attribution (money health vs project)

Two read paths on purpose — do **not** expect them to match dollar-for-dollar once you mix sync and ingest:

| Surface | Sources | Use for |
|---------|---------|---------|
| **MTD / 7-day burn / projected / balances** | All events (sync + ingest) | Wallet / prepaid health |
| **Explore → By project** (and charts when a project filter is set) | **Ingest if any** for that project, else provider sync only | Attribution — never `ingest + sync` in one project total |

`source=provider_sync` marks bill-sync rows. CLI / agent ingest uses `cli`, `agent`, etc. After a project has ingest rows, its project total ignores sync so connection-tagged duplicates do not inflate the figure. Multi-key `defaultTags.project` still feeds sync fallback when that project has no ingest yet.

**Fal dual-path:** middleware/CLI Fal ingest often stores `costUsd = 0` with the Fal `request_id` as `externalId`. After `npm run sync:fal`, Tokenledger matches `fal:{providerId}:billing:{requestId}` billing rows and copies billed cost onto those ingest rows (idempotent). Historical backfill without a fresh sync: `npm run reconcile:fal` (optional `-- --provider-id N`). Unmatched ingest stays pending `$0` in Explore; money-health MTD still includes sync.

**Smoke / fixtures:** set `source: "smoke"` (CLI: `--smoke`). Dashboards, hybrid ingest detection, and budget sums **hide** these by default. Legacy rows whose `agent` contains `smoke` are also hidden. Do not use bare `middleware` for fake curls.

**Failed calls:** `POST /api/ingest` with `outcome: "error"` (+ optional `errorCode`, `httpStatus`). Cost is forced to `0` and excluded from MTD/budgets (same spirit as smoke). Recurring clusters can surface on Overview and via `provider_error` alerts once those land.

### Response → ingest helpers

Schema-on-write normalizers map **known** provider response shapes to `IngestEventInput`. This is **not** a universal webhook — `adapter` must be `openai` | `openrouter` | `anthropic` | `deepseek`. Optional `kind` defaults to `chat` (token usage). `kind: "images"` and `kind: "embeddings"` work with `adapter: "openai"`. DeepSeek chat reuses the OpenAI-compatible parser (`adapter: "deepseek"`). Replicate/Jina embeds still use hand-built `/api/ingest`.

**In-process** (same Node app / sidecar that can import Tokenledger):

```ts
import { ingestFromResponse } from "@/lib/ingest/from-response";

ingestFromResponse({
  adapter: "openrouter",
  // kind: "chat", // default
  response: llmJson, // raw chat completion object
  meta: { project: "stylens", keyLabel: "stylens", agent: "style-analysis", feature: "tryon" },
});
```

**HTTP** (e.g. stylens-lite-api → local Tokenledger):

```bash
curl -s -X POST http://127.0.0.1:3000/api/ingest/from-response \
  -H 'content-type: application/json' \
  -d '{
    "adapter":"openrouter",
    "kind":"chat",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"style-analysis",
    "response":{"id":"gen-…","model":"anthropic/claude-sonnet-4","usage":{"prompt_tokens":100,"completion_tokens":40,"cost":0.002}}
  }'
```

Fixture / API smoke (hidden from UI):

```bash
curl -s -X POST http://127.0.0.1:3000/api/ingest/from-response \
  -H 'content-type: application/json' \
  -d '{
    "adapter":"openrouter",
    "project":"stylens",
    "source":"smoke",
    "agent":"from-response-smoke",
    "response":{"id":"gen-smoke","model":"anthropic/claude-sonnet-4","usage":{"prompt_tokens":11,"completion_tokens":7,"cost":0.001}}
  }'
```

Same auth as `/api/ingest` (`TOKENLEDGER_INGEST_SECRET` via Bearer or `x-tokenledger-ingest-secret`).

### OpenAI Images via from-response

After `/v1/images/generations` (or edits/variations) succeeds, POST the JSON (or a thin assembled subset) with `kind: "images"`. Include `model` when the vendor body omits it. Large `b64_json` payloads can be stripped — `data` length still sets `units`.

```bash
curl -s -X POST http://127.0.0.1:3000/api/ingest/from-response \
  -H 'content-type: application/json' \
  -d '{
    "adapter":"openai",
    "kind":"images",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"avatar-twin",
    "feature":"avatar",
    "source":"middleware",
    "response":{
      "created":1700000000,
      "model":"gpt-image-1",
      "data":[{"b64_json":"…"}],
      "usage":{"input_tokens":20,"output_tokens":80,"total_tokens":100}
    }
  }'
```

### OpenAI Embeddings via from-response

After `/v1/embeddings` succeeds, POST the JSON (or a thin assembled subset without vectors) with `kind: "embeddings"`.

```bash
curl -s -X POST http://127.0.0.1:3000/api/ingest/from-response \
  -H 'content-type: application/json' \
  -d '{
    "adapter":"openai",
    "kind":"embeddings",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"closet-embed",
    "feature":"identity",
    "source":"middleware",
    "response":{
      "object":"list",
      "model":"text-embedding-3-small",
      "data":[{"object":"embedding","index":0}],
      "usage":{"prompt_tokens":12,"total_tokens":12}
    }
  }'
```

### Hand-built image / embed events

Non-token APIs (Replicate/Jina embeds, Fal, or OpenAI without from-response) use `POST /api/ingest` with an explicit `unitType`. Same vendor `provider` slug as Connections — do not invent `openai-images`.

```bash
# OpenAI Images (hand-built; also valid)
curl -s -X POST http://127.0.0.1:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{
    "provider":"openai",
    "model":"gpt-image-1",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"avatar-twin",
    "feature":"avatar",
    "source":"middleware",
    "unitType":"image",
    "units":1,
    "externalId":"optional-vendor-id"
  }'

# Embeddings (Replicate / Jina / …)
curl -s -X POST http://127.0.0.1:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{
    "provider":"replicate",
    "model":"dinov3",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"closet-embed",
    "feature":"identity",
    "source":"middleware",
    "unitType":"embed",
    "units":1,
    "externalId":"prediction-…"
  }'

curl -s -X POST http://127.0.0.1:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{
    "provider":"jina",
    "model":"jina-embeddings-v3",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"closet-embed",
    "feature":"identity",
    "source":"middleware",
    "unitType":"embed",
    "units":1,
    "externalId":"optional-request-id"
  }'
```

### Ingest setup MCP (coding agents)

Optional **in-repo stdio** MCP — not a runtime package for your apps. Tools: `ingest_contract`, `scaffold_ingest_helper`, `verify_ingest` (smoke POSTs; hidden from dashboards).

Soft-enable env (`TOKENLEDGER_URL`, `TOKENLEDGER_INGEST_SECRET`) belongs on the **consuming app**, not in `mcp.json`. Generate the per-org `TOKENLEDGER_INGEST_SECRET` on Tokenledger **Settings → Ingest Secret** so events route to that org. For smoke verify, pass `projectDir` to that app root so the MCP loads `.env` / `.env.local`. Defaults: `http://127.0.0.1:3000`, no secret (single-org open local dev only).

```bash
# requires Tokenledger running for verify_ingest
npm run mcp
```

Cursor `mcp.json` (no `env` block). Prefer `--prefix` so the script resolves even if Cursor ignores `cwd`:

```json
{
  "mcpServers": {
    "tokenledger-ingest": {
      "command": "npm",
      "args": [
        "run",
        "mcp",
        "--prefix",
        "/absolute/path/to/tokenledger"
      ]
    }
  }
}
```

Guide → Sync & ingest has the same recipe. npm publish / HTTP MCP (`TOKENLEDGER_MCP_TRANSPORT=http`) are deferred until a shared hosted Tokenledger.

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Next.js on 127.0.0.1 |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Drizzle Studio |
| `npm run sync:openrouter` | Sync OpenRouter from DB |
| `npm run sync:openai` | Sync OpenAI org costs from DB |
| `npm run sync:anthropic` | Sync Anthropic cost report + messages usage tokens from DB |
| `npm run sync:gemini` | Verify Gemini key (no usage pull) |
| `npm run sync:replicate` | Verify Replicate token (no bill pull) |
| `npm run sync:jina` | Verify Jina key (tiny embeddings probe) |
| `npm run sync:deepseek` | Sync DeepSeek USD prepaid balance |
| `npm run sync:fal` | Sync Fal billing events + credits (+ reconcile ingest costs) |
| `npm run reconcile:fal` | Backfill Fal ingest costs from existing billing sync rows |
| `npm run cron:tick` | Sync all providers + run alerts (local scheduler / launchd) |
| `npm run ingest` | Log a tagged usage event to SQLite |
| `npm run check:fal-reconcile` | Fixture check for Fal request-id match + reconcile |
| `npm run mcp` | Ingest setup MCP (stdio; Cursor `mcp.json`) |
| `npm run alerts:check` | Evaluate budgets / low balance / spikes |
| `npm run alerts:test-telegram` | Send a sample Telegram message via Notifier |
| `… -- --from-env` | One-shot seed key from env then sync |

## Budgets & alerts (pluggable Notifier)

Alert rules call a **`Notifier`** interface — Telegram is the default adapter; webhook/discord share the same path.

```bash
# Create a monthly budget
curl -s -X POST http://127.0.0.1:3000/api/budgets \
  -H 'content-type: application/json' \
  -d '{"name":"Monthly global","amountUsd":50,"period":"monthly","scope":"global"}'

# Telegram rule (bot token encrypted at rest; or set TELEGRAM_BOT_TOKEN)
curl -s -X POST http://127.0.0.1:3000/api/alerts/rules \
  -H 'content-type: application/json' \
  -d '{"kind":"budget","channel":"telegram","target":"YOUR_CHAT_ID","botToken":"123:ABC"}'

# Evaluate + deliver
curl -s -X POST http://127.0.0.1:3000/api/alerts/run
# or
npm run alerts:check

# One-shot Telegram ping (uses a saved telegram rule, or TELEGRAM_* env)
npm run alerts:test-telegram
# Dashboard: Budgets & alerts → Send test on the rule form or a saved rule
# TELEGRAM_CHAT_ID=123 npm run alerts:test-telegram
# npm run alerts:test-telegram -- --chat-id=123 --message="hello"
```

**Cron** (iterates every organization: syncs keyed providers + runs per-org alerts — same `runCronTick` either way; CLI accepts optional `-- --org <slug>`):

**Local (preferred while Next may be stopped):** CLI against SQLite, optional launchd every 15 minutes. Sync paths share a `data/sync.lock` so CLI `cron:tick` and the Next dashboard do not interleave SQLite writers (prevents index corruption). If a tick returns 409 / “another sync is running”, wait and retry. If integrity ever fails: stop `dev`, run `npm run db:repair`.

```bash
npm run cron:tick
# or nvm-safe wrapper for launchd:
./scripts/cron-tick.sh

mkdir -p ~/Library/Logs/tokenledger
# Edit scripts/launchd/com.tokenledger.cron-tick.plist.example:
#   REPLACE_REPO_ROOT → absolute path to this clone
#   REPLACE_HOME → your home directory (e.g. /Users/you)
cp scripts/launchd/com.tokenledger.cron-tick.plist.example \
  ~/Library/LaunchAgents/com.tokenledger.cron-tick.plist
# (after editing the copied plist)
launchctl load ~/Library/LaunchAgents/com.tokenledger.cron-tick.plist
launchctl start com.tokenledger.cron-tick   # optional immediate run
```

**Hosted / always-on:** platform cron (Cloudflare, Vercel, systemd, …) should POST the HTTP route — not the CLI.

```bash
curl -s -X POST http://127.0.0.1:3000/api/cron/sync \
  -H "Authorization: Bearer $TOKENLEDGER_CRON_SECRET"
```

Set `TOKENLEDGER_CRON_SECRET` when exposing that route beyond localhost. Platform wiring is out of scope for the local launchd sample.

## Status

Shippable for local personal / small-team use:

- OpenRouter / OpenAI / Anthropic / Fal / Gemini connect + sync
- Overview: month navigator, prepaid wallets, Explore (top 5 + more), Recent activity with Load more
- Manual prepaid ledger for Anthropic / OpenAI
- Budgets + pluggable alerts (Telegram / webhook)
- Tagged ingest API + CLI; hybrid attribution (By project prefers ingest, else sync)
- In-app Guide at `/guide`

Hosted packaging: Docker Compose on the ThinkPad homelab, Caddy `tokenledger.hsv`, systemd HTTP cron. Public hostname cutover uses `BETTER_AUTH_URL` plus `BETTER_AUTH_TRUSTED_ORIGINS`.

**Bill-sync reality:** Replicate / Jina / Gemini still have no public usage-cost API on API keys (verify-only). DeepSeek syncs prepaid USD balance only. Fal is the dual-path slug that reconciles billing → tagged ingest after sync.

## License

MIT — see [LICENSE](LICENSE).
