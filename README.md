# Tokenledger

Personal-first multi-provider AI spend tracker. Local SQLite, tagged usage, budgets, and wallet alerts — built to dogfood against OpenRouter, OpenAI, Anthropic, Gemini, then Fal / Replicate for Stylens-style image spend.

## Setup

Requires **Node 26** (Active LTS). With nvm:

```bash
nvm install
nvm use
cp .env.example .env
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Next.js dev server |
| `npm run db:generate` | Generate Drizzle migrations from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to local SQLite |
| `npm run db:studio` | Drizzle Studio |

## Status

- Scaffold: Next.js + Drizzle + better-sqlite3 (Node 26)
- Schema: `providers`, `usage_events` (tags + unit_type), `balances`, `budgets`, `alert_rules`, `alert_deliveries`
- Next: OpenRouter usage + credit sync
