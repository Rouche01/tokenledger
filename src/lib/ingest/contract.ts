/**
 * Canonical ingest contract — single source for Guide, README pointers, and MCP.
 * Keep field lists here; do not hardcode adapters/unitTypes/endpoints in docs UI.
 */
import { UNIT_TYPES } from "@/db/schema";
import { PROJECT_PRESETS } from "@/lib/ingest/defaults";
import {
  DEFAULT_RESPONSE_KIND,
  RESPONSE_ADAPTERS,
  RESPONSE_KINDS,
} from "@/lib/ingest/from-response/dispatch";

export const INGEST_CONTRACT_VERSION = 8 as const;

export const INGEST_ENV = {
  url: "TOKENLEDGER_URL",
  secret: "TOKENLEDGER_INGEST_SECRET",
  defaultUrl: "http://127.0.0.1:3000",
} as const;

export const INGEST_AUTH = {
  /** `Authorization: Bearer <TOKENLEDGER_INGEST_SECRET>` */
  bearerScheme: "Bearer",
  authorizationHeader: "authorization",
  /** Alternate header with the raw secret (no Bearer prefix). */
  secretHeader: "x-tokenledger-ingest-secret",
} as const;

export const INGEST_ENDPOINTS = {
  event: {
    method: "POST",
    path: "/api/ingest",
    summary:
      "Hand-built or non-token spend (Fal images, Ollama, custom units). Set unitType, units, costUsd when known; pass externalId for idempotency. For failed provider calls set outcome=error (+ optional errorCode, httpStatus); cost is forced to 0 and excluded from money totals.",
  },
  fromResponse: {
    method: "POST",
    path: "/api/ingest/from-response",
    summary:
      "LLM / media calls. Send adapter + raw (or assembled) provider JSON (+ optional kind, default chat). kind=images|embeddings work with adapter=openai. Replicate/Jina embeds still use hand-built /api/ingest. Prefer responses with a stable id when available.",
  },
} as const;

export const INGEST_RESPONSE_ADAPTERS = RESPONSE_ADAPTERS;

export const INGEST_RESPONSE_KINDS = RESPONSE_KINDS;

export const INGEST_DEFAULT_RESPONSE_KIND = DEFAULT_RESPONSE_KIND;

export const INGEST_UNIT_TYPES = UNIT_TYPES;

/** Call-site / body tag fields agents should set. */
export const INGEST_TAG_FIELDS = [
  {
    name: "project",
    required: true,
    note: "Always set. Presets: jobsync, stylens, relay-os, voltmem (or any string).",
  },
  {
    name: "keyLabel",
    required: false,
    note: "Match a Connections key label so defaultTags merge in.",
  },
  {
    name: "agent",
    required: false,
    note: "Call-site agent name (e.g. style-analysis).",
  },
  {
    name: "feature",
    required: false,
    note: "Call-site feature (e.g. tryon, segment).",
  },
  {
    name: "team",
    required: false,
    note: "Optional Wedge B tag.",
  },
  {
    name: "customer",
    required: false,
    note: "Optional Wedge B tag.",
  },
  {
    name: "source",
    required: false,
    note: 'Live app traffic: "middleware" (or similar). Fixtures: "smoke" (hidden from dashboards).',
  },
] as const;

export const INGEST_SOFT_ENABLE = {
  rule: "If TOKENLEDGER_URL or TOKENLEDGER_INGEST_SECRET is missing in the app, skip ingest (no-op). Do not fail the product path.",
  fireAndForget:
    "Log ingest failures; never throw into the user-facing request. On Cloudflare Workers, schedule with waitUntil.",
  serverSecretOptional:
    "Generate a per-organization ingest secret on Settings → Ingest Secret and set it as TOKENLEDGER_INGEST_SECRET on the consuming app (events automatically route to that org). Global TOKENLEDGER_INGEST_SECRET on the Tokenledger server (or open ingest when unset) is a single-org local-dev fallback only and is disabled whenever 2+ organizations exist.",
} as const;

export const INGEST_HYBRID_ATTRIBUTION =
  "After a project has any ingest rows, Explore project totals use ingest only for that project — not ingest + sync — so connection-tagged sync does not double-count.";

/**
 * When costUsd is omitted on ingest: estimate from known public rates
 * (chat/embed token tables, image flat or image-token rates); if no rate fits,
 * persist 0 (unknown — not free). Always prefer an explicit costUsd from the
 * provider or caller when available.
 */
export const INGEST_PRICING_RULE =
  "Omit costUsd → Tokenledger estimates from public list rates when model + tokens/units are known; otherwise stores 0 (unknown). Prefer provider-reported costUsd whenever available. Estimates are dogfood-grade, not invoices.";

export const INGEST_OUTCOME_RULE =
  'Default outcome is "ok" (spend). Set outcome="error" on failed provider calls (retired model, 4xx/5xx). costUsd is forced to 0; default unitType=request, units=1. Pass errorCode (e.g. not_found_error) and httpStatus when known. Error rows are excluded from MTD/budgets; recurring clusters can surface on Overview and via provider_error alerts.';

export const INGEST_NON_GOALS = [
  "Runtime npm/pypi client SDK (apps use fetch + soft-enable helper)",
  "Universal webhook that accepts arbitrary provider JSON without an explicit adapter",
  "Writing SQLite from external apps (always HTTP → running Tokenledger)",
] as const;

export type IngestContract = {
  version: typeof INGEST_CONTRACT_VERSION;
  env: typeof INGEST_ENV;
  auth: typeof INGEST_AUTH;
  endpoints: typeof INGEST_ENDPOINTS;
  responseAdapters: readonly string[];
  responseKinds: readonly string[];
  defaultResponseKind: typeof INGEST_DEFAULT_RESPONSE_KIND;
  unitTypes: readonly string[];
  tagFields: typeof INGEST_TAG_FIELDS;
  projectPresets: string[];
  softEnable: typeof INGEST_SOFT_ENABLE;
  hybridAttribution: typeof INGEST_HYBRID_ATTRIBUTION;
  pricing: typeof INGEST_PRICING_RULE;
  outcome: typeof INGEST_OUTCOME_RULE;
  nonGoals: typeof INGEST_NON_GOALS;
};

/** Structured contract for MCP tools and JSON consumers. */
export function getIngestContract(): IngestContract {
  return {
    version: INGEST_CONTRACT_VERSION,
    env: INGEST_ENV,
    auth: INGEST_AUTH,
    endpoints: INGEST_ENDPOINTS,
    responseAdapters: [...INGEST_RESPONSE_ADAPTERS],
    responseKinds: [...INGEST_RESPONSE_KINDS],
    defaultResponseKind: INGEST_DEFAULT_RESPONSE_KIND,
    unitTypes: [...INGEST_UNIT_TYPES],
    tagFields: INGEST_TAG_FIELDS,
    projectPresets: Object.keys(PROJECT_PRESETS).filter(
      (k) => k !== "relay", // alias of relay-os
    ),
    softEnable: INGEST_SOFT_ENABLE,
    hybridAttribution: INGEST_HYBRID_ATTRIBUTION,
    pricing: INGEST_PRICING_RULE,
    outcome: INGEST_OUTCOME_RULE,
    nonGoals: INGEST_NON_GOALS,
  };
}

/** Human/agent-readable brief (Guide excerpts, MCP ingest_contract tool). */
export function formatIngestContractMarkdown(
  contract: IngestContract = getIngestContract(),
): string {
  const adapters = contract.responseAdapters.join(" | ");
  const kinds = contract.responseKinds.join(" | ");
  const units = contract.unitTypes.join(" | ");
  const tags = contract.tagFields
    .map(
      (t) =>
        `- \`${t.name}\`${t.required ? " (required)" : ""} — ${t.note}`,
    )
    .join("\n");
  const nonGoals = contract.nonGoals.map((g) => `- ${g}`).join("\n");

  return `# Tokenledger ingest contract (v${contract.version})

## Endpoints

- \`${contract.endpoints.fromResponse.method} ${contract.endpoints.fromResponse.path}\` — ${contract.endpoints.fromResponse.summary}
- \`${contract.endpoints.event.method} ${contract.endpoints.event.path}\` — ${contract.endpoints.event.summary}

## Auth

- Env (app → Tokenledger): \`${contract.env.url}\`, \`${contract.env.secret}\`
- Default URL: \`${contract.env.defaultUrl}\`
- Headers: \`${contract.auth.authorizationHeader}: ${contract.auth.bearerScheme} <secret>\` or \`${contract.auth.secretHeader}: <secret>\`
- ${contract.softEnable.serverSecretOptional}

## Soft-enable

- ${contract.softEnable.rule}
- ${contract.softEnable.fireAndForget}

## from-response adapters

\`${adapters}\`

## from-response kinds

\`${kinds}\` (default \`${contract.defaultResponseKind}\`). \`chat\` for all adapters; \`images\` and \`embeddings\` for \`adapter: openai\`. Replicate/Jina embeds stay on hand-built \`POST /api/ingest\` with \`unitType: embed\`.

## unitType values

\`${units}\`

## Tags

${tags}

## Project presets

\`${contract.projectPresets.join("`, `")}\`

## Hybrid attribution

${contract.hybridAttribution}

## Pricing (omit costUsd)

${contract.pricing}

## Failure outcome

${contract.outcome}

## Non-goals

${nonGoals}
`;
}

export function curlFromResponseExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.fromResponse;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
  -d '{
    "adapter":"anthropic",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"style-analysis",
    "feature":"tryon",
    "source":"middleware",
    "response":{"id":"msg_…","model":"claude-sonnet-4","usage":{"input_tokens":100,"output_tokens":40}}
  }'`;
}

/** OpenAI Images via from-response (kind=images). Attach model when the API omits it. */
export function curlFromResponseImagesExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.fromResponse;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
  -d '{
    "adapter":"openai",
    "kind":"images",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"avatar-twin",
    "feature":"avatar",
    "source":"middleware",
    "response":{"created":1700000000,"model":"gpt-image-1","data":[{"b64_json":"…"}],"usage":{"input_tokens":20,"output_tokens":80,"total_tokens":100}}
  }'`;
}

/** OpenAI Embeddings via from-response (kind=embeddings). Vectors may be stripped. */
export function curlFromResponseEmbeddingsExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.fromResponse;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
  -d '{
    "adapter":"openai",
    "kind":"embeddings",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"closet-embed",
    "feature":"identity",
    "source":"middleware",
    "response":{"object":"list","model":"text-embedding-3-small","data":[{"object":"embedding","index":0}],"usage":{"prompt_tokens":12,"total_tokens":12}}
  }'`;
}

export function curlEventExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.event;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
  -d '{
    "provider":"fal",
    "model":"fal-ai/nano-banana/edit",
    "project":"stylens",
    "keyLabel":"stylens",
    "feature":"edit",
    "agent":"fal",
    "source":"middleware",
    "unitType":"image",
    "units":1,
    "externalId":"fal-req-…"
  }'`;
}

/** Failed provider call (retired model, 4xx) — excluded from spend totals. */
export function curlFailureEventExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.event;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
  -d '{
    "provider":"anthropic",
    "model":"claude-sonnet-4-5-20250929",
    "project":"stylens",
    "keyLabel":"stylens",
    "agent":"style-analysis",
    "source":"middleware",
    "outcome":"error",
    "errorCode":"not_found_error",
    "httpStatus":404
  }'`;
}

/** Hand-built OpenAI Images spend (until from-response kind=images ships). */
export function curlImageEventExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.event;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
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
  }'`;
}

/** Hand-built embed spend (Replicate / Jina / etc.). */
export function curlEmbedEventExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.event;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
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
  }'`;
}

/** Hand-built Jina embed spend (same shape; provider slug = jina). */
export function curlJinaEmbedEventExample(
  baseUrl: string = INGEST_ENV.defaultUrl,
): string {
  const { path } = INGEST_ENDPOINTS.event;
  return `curl -s -X POST ${baseUrl}${path} \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $${INGEST_ENV.secret}" \\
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
  }'`;
}
