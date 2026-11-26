# Tokenledger

Personal-first multi-provider AI spend tracker. Local SQLite, tagged usage, budgets, and wallet alerts — built to dogfood against OpenRouter, OpenAI, Anthropic, Gemini, then Fal / Replicate for Stylens-style image spend.

## Setup

Requires **Node 26** (Active LTS). With nvm:

```bash
nvm install
nvm use
cp .env.example .env
# set TOKENLEDGER_MASTER_KEY to a long random string
npm install
npm run db:migrate
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

## OpenRouter (first provider)

Provider keys are stored **encrypted in SQLite** (dashboard / API). Only `TOKENLEDGER_MASTER_KEY` belongs in `.env`.

**Preferred — connect via API** (dashboard will wrap this):

```bash
curl -s -X POST http://127.0.0.1:3000/api/providers/openrouter \
  -H 'content-type: application/json' \
  -d '{"apiKey":"sk-or-v1-...","defaultTags":{"project":"jobsync","source":"provider_sync"}}'
```

**Sync** (reads the DB connection; does not use `.env` keys):

```bash
curl -s -X POST http://127.0.0.1:3000/api/sync/openrouter
# or
npm run sync:openrouter
```

**One-shot seed from env** (optional; overwrites the stored OpenRouter key):

```bash
OPENROUTER_API_KEY=sk-or-v1-... npm run sync:openrouter -- --from-env
```

- Normal API key → `GET /api/v1/key` + daily rollup fallback  
- Management key → also `GET /activity` (per-model days) and `GET /credits`

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Next.js on 127.0.0.1 |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Drizzle Studio |
| `npm run sync:openrouter` | Sync OpenRouter from DB |
| `… -- --from-env` | One-shot seed key from `OPENROUTER_API_KEY` then sync |

## Status

- Scaffold + Node 26 lock
- Schema migrated (tags + `unit_type`)
- OpenRouter connect/sync live
- Dashboard on `/` (MTD, burn, balances, explore filters, connect/sync)
- Next: OpenAI / Anthropic / Gemini sync
