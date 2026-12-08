import Link from "next/link";
import type { ReactNode } from "react";

import {
  curlEmbedEventExample,
  curlEventExample,
  curlFailureEventExample,
  curlFromResponseExample,
  curlFromResponseEmbeddingsExample,
  curlFromResponseImagesExample,
  curlImageEventExample,
  curlJinaEmbedEventExample,
  INGEST_AUTH,
  INGEST_DEFAULT_RESPONSE_KIND,
  INGEST_ENDPOINTS,
  INGEST_ENV,
  INGEST_HYBRID_ATTRIBUTION,
  INGEST_OUTCOME_RULE,
  INGEST_PRICING_RULE,
  INGEST_RESPONSE_ADAPTERS,
  INGEST_RESPONSE_KINDS,
  INGEST_SOFT_ENABLE,
  INGEST_UNIT_TYPES,
} from "@/lib/ingest/contract";

import { GuideToc } from "./guide-toc";

const ADAPTERS_LABEL = INGEST_RESPONSE_ADAPTERS.join(" | ");
const KINDS_LABEL = INGEST_RESPONSE_KINDS.join(" | ");
const UNIT_TYPES_LABEL = INGEST_UNIT_TYPES.join(" | ");
const FROM_RESPONSE_LABEL = `${INGEST_ENDPOINTS.fromResponse.method} ${INGEST_ENDPOINTS.fromResponse.path}`;
const EVENT_LABEL = `${INGEST_ENDPOINTS.event.method} ${INGEST_ENDPOINTS.event.path}`;

const PROVIDERS = [
  {
    name: "OpenRouter",
    where: "Create a key in your OpenRouter dashboard.",
    syncs:
      "Usage and credits; a management key also unlocks per-model /activity detail.",
    gotcha: "A normal key still syncs usage and credits.",
  },
  {
    name: "OpenAI",
    where:
      "Create an Organization Admin key (sk-admin…) in your OpenAI organization.",
    syncs: "Organization cost data.",
    gotcha: "Project keys are not enough for cost sync.",
  },
  {
    name: "Anthropic",
    where:
      "Create an Admin key (sk-ant-admin…) in a Console organization that supports the Admin API.",
    syncs: "Usage/cost reports; no public remaining-balance API.",
    gotcha: "Individual accounts often cannot create Admin keys.",
  },
  {
    name: "Fal",
    where: (
      <>
        Create a key at{" "}
        <a
          href="https://fal.ai/dashboard/keys"
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          fal.ai/dashboard/keys
        </a>{" "}
        and choose the BILLING preset (billing:usage:read).
      </>
    ),
    syncs: "Billing usage and prepaid wallet.",
    gotcha: "The API preset alone will not sync usage.",
  },
  {
    name: "Gemini",
    where: "Create a key in Google AI Studio.",
    syncs:
      "Key verification only for now; spend can arrive through tagged ingest.",
    gotcha: "No usage API sync yet.",
  },
  {
    name: "Replicate",
    where: (
      <>
        Create a token at{" "}
        <a
          href="https://replicate.com/account/api-tokens"
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          replicate.com/account/api-tokens
        </a>{" "}
        (starts with{" "}
        <span className="font-mono text-xs">r8_</span>).
      </>
    ),
    syncs:
      "Key verification only; credit balance is not on the API token. Log predictions with tagged ingest (unitType image or embed).",
    gotcha:
      "No public bill sync yet — use POST /api/ingest for project attribution.",
  },
  {
    name: "Jina",
    where: (
      <>
        Create a key at{" "}
        <a
          href="https://jina.ai/api-dashboard/key-manager"
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          jina.ai/api-dashboard/key-manager
        </a>{" "}
        (starts with{" "}
        <span className="font-mono text-xs">jina_</span>).
      </>
    ),
    syncs:
      "Key verification via a tiny embeddings probe; no usage-history API. Log production embeds with tagged ingest (unitType=embed).",
    gotcha:
      "Sync burns a few tokens to verify the key — prefer infrequent sync; project spend comes from ingest.",
  },
  {
    name: "DeepSeek",
    where: (
      <>
        Create a key at{" "}
        <a
          href="https://platform.deepseek.com/api_keys"
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          platform.deepseek.com/api_keys
        </a>
        .
      </>
    ),
    syncs:
      "Prepaid wallet via GET /user/balance (USD when present). No usage-history API.",
    gotcha:
      "Log chat with from-response adapter=deepseek (OpenAI-compatible JSON). CNY-only wallets leave USD balance empty.",
  },
] as const;

function Callout({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 rounded-md border border-border bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
      {children}
    </p>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-foreground">{label}</p>
      <p className="mt-1 text-sm leading-5 text-muted-foreground">{children}</p>
    </div>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded-md border border-border bg-muted px-4 py-3 font-mono text-xs leading-5 text-muted-foreground whitespace-pre-wrap break-all">
      {children}
    </pre>
  );
}

export function GuideView() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pt-8 pb-12">
      <div className="mb-6 md:mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Guide</h1>
        <p className="mt-2 text-muted-foreground">
          How to connect providers, sync spend, and read your ledger.
        </p>
      </div>

      <div className="mb-6 md:hidden">
        <GuideToc variant="chips" />
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-12">
        <div className="hidden md:block">
          <GuideToc variant="sidebar" />
        </div>

        <article className="min-w-0">
          <section id="get-started" className="scroll-mt-24 border-b border-border pb-6">
            <h2 className="text-xl font-semibold tracking-tight">Get started</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Run Tokenledger locally and open the app. API keys stay encrypted
              on this machine and are never shown again in cleartext.
            </p>
            <ol className="mt-4 list-decimal pl-5 text-sm leading-6">
              <li className="mb-2">
                Open{" "}
                <Link href="/connections" className="text-primary hover:underline">
                  Connections
                </Link>
                .
              </li>
              <li>
                Choose{" "}
                <Link
                  href="/connections/add"
                  className="text-primary hover:underline"
                >
                  Add provider
                </Link>{" "}
                and connect a key.
              </li>
            </ol>
            <Callout>
              Keys are encrypted with TOKENLEDGER_MASTER_KEY and stored locally.
            </Callout>
          </section>

          <section
            id="connect-providers"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Connect providers
            </h2>
            <div className="mt-4">
              {PROVIDERS.map((p) => (
                <div
                  key={p.name}
                  className="grid grid-cols-1 gap-3 border-t border-border py-4 sm:grid-cols-4 sm:gap-4"
                >
                  <h3 className="text-sm font-semibold">{p.name}</h3>
                  <Field label="Where to get the key">{p.where}</Field>
                  <Field label="What Tokenledger syncs">{p.syncs}</Field>
                  <Field label="Common gotcha">{p.gotcha}</Field>
                </div>
              ))}
              <div className="border-t border-border" />
            </div>
          </section>

          <section
            id="sync-ingest"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Sync & ingest
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Sync pulls provider billing into SQLite (wallet health). Tagged
              ingest records app traffic with project / agent / feature so
              Explore can attribute spend — use it when sync cannot (Gemini,
              Fal image calls mid-request, or any LLM call you want tagged).
              Schedule a full sync + alerts with{" "}
              <span className="font-mono text-xs">npm run cron:tick</span>{" "}
              (launchd sample in the README) or, when the app is always on,{" "}
              <span className="font-mono text-xs">POST /api/cron/sync</span>.
            </p>
            <Callout>
              Each connection is a (provider, key label) pair. Keep jobsync and
              stylens as separate OpenRouter keys; adding a label never replaces
              a sibling key. Pass the same{" "}
              <span className="font-mono text-xs">keyLabel</span> on ingest so
              connection defaults merge in.
            </Callout>
            <Callout>
              Fal call-site ingest may show $0 until billing sync reconciles by
              request id (
              <span className="font-mono text-xs">externalId</span>
              ). After{" "}
              <span className="font-mono text-xs">npm run sync:fal</span>, costs
              copy onto matched middleware rows; backfill with{" "}
              <span className="font-mono text-xs">npm run reconcile:fal</span>.
              Money-health MTD still includes sync; Explore project totals stay
              ingest-preferred.
            </Callout>

            <h3 className="mt-6 text-sm font-semibold tracking-tight">
              Soft-enable from your app
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {INGEST_SOFT_ENABLE.rule}
            </p>
            <ul className="mt-3 list-disc pl-5 text-sm leading-6 text-muted-foreground">
              <li className="mb-1">
                <span className="font-mono text-xs text-foreground">
                  {INGEST_ENV.url}
                </span>{" "}
                — base URL, e.g.{" "}
                <span className="font-mono text-xs">{INGEST_ENV.defaultUrl}</span>
              </li>
              <li>
                <span className="font-mono text-xs text-foreground">
                  {INGEST_ENV.secret}
                </span>{" "}
                — generate a per-organization secret on{" "}
                <Link href="/settings#ingest-secret" className="font-medium text-primary hover:underline">
                  Settings → Ingest Secret
                </Link>{" "}
                and set it on the consuming app. Send as{" "}
                <span className="font-mono text-xs">
                  {INGEST_AUTH.authorizationHeader}: {INGEST_AUTH.bearerScheme} …
                </span>{" "}
                or{" "}
                <span className="font-mono text-xs">{INGEST_AUTH.secretHeader}</span>
                . {INGEST_SOFT_ENABLE.serverSecretOptional}
              </li>
            </ul>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {INGEST_SOFT_ENABLE.fireAndForget}
            </p>

            <h3 className="mt-6 text-sm font-semibold tracking-tight">
              Two endpoints
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={FROM_RESPONSE_LABEL}>
                {INGEST_ENDPOINTS.fromResponse.summary} Adapters:{" "}
                <span className="font-mono text-xs">{ADAPTERS_LABEL}</span>.
                Optional{" "}
                <span className="font-mono text-xs">kind</span>:{" "}
                <span className="font-mono text-xs">{KINDS_LABEL}</span>{" "}
                (default{" "}
                <span className="font-mono text-xs">
                  {INGEST_DEFAULT_RESPONSE_KIND}
                </span>
                ).
              </Field>
              <Field label={EVENT_LABEL}>
                {INGEST_ENDPOINTS.event.summary}{" "}
                <span className="font-mono text-xs">unitType</span>:{" "}
                <span className="font-mono text-xs">{UNIT_TYPES_LABEL}</span>.
              </Field>
            </div>

            <h3 className="mt-6 text-sm font-semibold tracking-tight">
              Tags that matter
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Always set{" "}
              <span className="font-mono text-xs">project</span> and usually{" "}
              <span className="font-mono text-xs">keyLabel</span>. Add{" "}
              <span className="font-mono text-xs">agent</span> and{" "}
              <span className="font-mono text-xs">feature</span> at the call
              site (e.g.{" "}
              <span className="font-mono text-xs">style-analysis</span>,{" "}
              <span className="font-mono text-xs">segment</span>). Use{" "}
              <span className="font-mono text-xs">source: &quot;middleware&quot;</span>{" "}
              (or similar) for live app traffic;{" "}
              <span className="font-mono text-xs">source: &quot;smoke&quot;</span>{" "}
              hides fixtures from dashboards.
            </p>
            <Callout>{INGEST_HYBRID_ATTRIBUTION}</Callout>
            <Callout>{INGEST_PRICING_RULE}</Callout>
            <Callout>{INGEST_OUTCOME_RULE}</Callout>

            <h3 className="mt-6 text-sm font-semibold tracking-tight">
              Copy-paste
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              LLM (from-response, kind defaults to chat):
            </p>
            <CodeBlock>{curlFromResponseExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              OpenAI Images (from-response,{" "}
              <span className="font-mono text-xs">kind: images</span>). Attach{" "}
              <span className="font-mono text-xs">model</span> when the API omits
              it; you may strip large{" "}
              <span className="font-mono text-xs">b64_json</span> and keep{" "}
              <span className="font-mono text-xs">data: [{}]</span> for unit
              count.
            </p>
            <CodeBlock>{curlFromResponseImagesExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              OpenAI Embeddings (from-response,{" "}
              <span className="font-mono text-xs">kind: embeddings</span>).
              Strip vectors if you want — keep{" "}
              <span className="font-mono text-xs">data</span> length +{" "}
              <span className="font-mono text-xs">usage</span>.
            </p>
            <CodeBlock>{curlFromResponseEmbeddingsExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Fal / hosted image (explicit event):
            </p>
            <CodeBlock>{curlEventExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Failed provider call (
              <span className="font-mono text-xs">outcome: error</span>
              ) — cost forced to $0; excluded from MTD / budgets:
            </p>
            <CodeBlock>{curlFailureEventExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              OpenAI Images hand-built (still valid; same{" "}
              <span className="font-mono text-xs">provider: openai</span>):
            </p>
            <CodeBlock>{curlImageEventExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Embed hand-built (Replicate):
            </p>
            <CodeBlock>{curlEmbedEventExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Embed hand-built (Jina):
            </p>
            <CodeBlock>{curlJinaEmbedEventExample()}</CodeBlock>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Local CLI (writes SQLite; server optional):{" "}
              <span className="font-mono text-xs">
                npm run ingest -- --provider … --project stylens …
              </span>
              . Scaffold a thin helper in your app (soft-enable + the two POSTs)
              rather than adding a package — coding agents can copy this shape
              in a few lines.
            </p>

            <h3 className="mt-6 text-sm font-semibold tracking-tight">
              For coding agents (MCP)
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Optional in-repo MCP (stdio) teaches the contract, scaffolds a
              soft-enable helper, and smoke-tests ingest. Humans can ignore
              this and use curl above. Keep Tokenledger running (
              <span className="font-mono text-xs">npm run dev</span>) so{" "}
              <span className="font-mono text-xs">verify_ingest</span> can
              reach the API.
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Add to Cursor MCP settings (
              <span className="font-mono text-xs">mcp.json</span>). Use{" "}
              <span className="font-mono text-xs">npm --prefix</span> pointing
              at this checkout — no{" "}
              <span className="font-mono text-xs">env</span> block. Put{" "}
              <span className="font-mono text-xs">{INGEST_ENV.url}</span> +{" "}
              <span className="font-mono text-xs">{INGEST_ENV.secret}</span>{" "}
              on the consuming app; pass that app’s root as{" "}
              <span className="font-mono text-xs">projectDir</span> to{" "}
              <span className="font-mono text-xs">verify_ingest</span>.
            </p>
            <CodeBlock>
              {`{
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
}`}
            </CodeBlock>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Tools:{" "}
              <span className="font-mono text-xs">ingest_contract</span>,{" "}
              <span className="font-mono text-xs">scaffold_ingest_helper</span>,{" "}
              <span className="font-mono text-xs">verify_ingest</span>. Smoke
              events use{" "}
              <span className="font-mono text-xs">source: smoke</span> and stay
              hidden on Overview. Defaults to{" "}
              <span className="font-mono text-xs">{INGEST_ENV.defaultUrl}</span>{" "}
              with no secret when unset. npm publish / HTTP MCP are deferred.
            </p>
          </section>

          <section
            id="prepaid-balances"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Prepaid balances
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              OpenRouter and Fal show wallet balances from sync.
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              For Anthropic and OpenAI, use Set balance or Record top-up on
              Connections; Tokenledger tracks the seed balance minus spend.
            </p>
            <Callout>
              Buy credits in the provider Console, then record the top-up here.
              Tokenledger cannot purchase credits for you.
            </Callout>
          </section>

          <section
            id="reading-overview"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Reading Overview
            </h2>
            <ul className="mt-3 text-sm leading-6 text-muted-foreground">
              <li className="mb-2">
                Month navigator moves between UTC months.
              </li>
              <li className="mb-2">
                Prepaid wallets is the sum of known provider balances.
              </li>
              <li className="mb-2">
                Explore shows the top five in each column; open more for the
                full list.
              </li>
              <li>
                Recent activity switches between Model, Model + day, and Raw;
                Load more appends rows. Usage days are provider UTC days; Today
                and Yesterday labels use local time.
              </li>
            </ul>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Keep aggregated view as primary; raw rows remain available for
              detail.
            </p>
          </section>

          <section id="alerts" className="scroll-mt-24 border-b border-border py-6">
            <h2 className="text-xl font-semibold tracking-tight">Alerts</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Create budgets, low-balance, spend-spike, and{" "}
              <span className="font-mono text-xs">provider_error</span> rules
              (recurring failed calls). Telegram or webhook delivery is
              optional.
            </p>
            <p className="mt-3 text-sm leading-6">
              Configure alerts under{" "}
              <Link href="/budgets" className="text-primary hover:underline">
                Budgets
              </Link>
              .
            </p>
          </section>

          <section
            id="workspaces"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Access &amp; workspaces
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Tokenledger is invite-only multi-tenant: every provider key,
              usage event, balance, budget, alert rule, and ingest secret is
              strictly scoped to an organization. Public self-serve signup is
              disabled for now.
            </p>
            <ul className="mt-3 list-disc pl-5 text-sm leading-6 text-muted-foreground">
              <li className="mb-1">
                Bootstrap the first owner locally via{" "}
                <span className="font-mono text-xs text-foreground">
                  npm run auth:bootstrap-owner -- --email … --password …
                </span>
                .
              </li>
              <li className="mb-1">
                Invite teammates from{" "}
                <Link
                  href="/settings#team"
                  className="text-primary hover:underline"
                >
                  Settings → Team &amp; Invites
                </Link>
                . Copy the generated{" "}
                <span className="font-mono text-xs text-foreground">
                  /invite/&lt;token&gt;
                </span>{" "}
                link so the recipient can set a password and join directly.
              </li>
              <li>
                Manage your organization&apos;s machine ingest bearer secret in{" "}
                <Link
                  href="/settings#ingest-secret"
                  className="text-primary hover:underline"
                >
                  Settings → Ingest Secret
                </Link>
                , and sign out anytime from the account menu in the top bar.
              </li>
            </ul>
          </section>

          <div className="flex flex-wrap items-center gap-6 pt-6">
            <Link
              href="/connections/add"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Add provider
            </Link>
            <Link
              href="/"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Back to Overview
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
