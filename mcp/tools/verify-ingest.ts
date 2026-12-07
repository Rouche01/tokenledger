import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { INGEST_ENDPOINTS, INGEST_ENV } from "../../src/lib/ingest/contract";

import {
  authHeaders,
  resolveMcpIngestConfig,
  type McpIngestConfig,
} from "../config";

const inputSchema = z.object({
  project: z
    .string()
    .min(1)
    .default("stylens")
    .describe("Project tag on the smoke event"),
  keyLabel: z
    .string()
    .min(1)
    .optional()
    .describe("Connections keyLabel (defaults to project)"),
  probe: z
    .enum(["from-response", "event", "both"])
    .default("both")
    .describe("Which ingest endpoint(s) to smoke-test"),
  projectDir: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Consuming app root — load TOKENLEDGER_URL + TOKENLEDGER_INGEST_SECRET from .env then .env.local (preferred over MCP process env)",
    ),
  envFile: z
    .string()
    .min(1)
    .optional()
    .describe("Explicit path to an env file (merged after projectDir)"),
  baseUrl: z
    .string()
    .min(1)
    .optional()
    .describe("Override Tokenledger base URL (wins over env files)"),
  ingestSecret: z
    .string()
    .optional()
    .describe(
      "Override ingest secret (wins over env files). Empty string = no auth header",
    ),
});

type ProbeResult = {
  path: string;
  ok: boolean;
  status?: number;
  bodySnippet?: string;
  error?: string;
};

async function postJson(
  config: McpIngestConfig,
  path: string,
  body: unknown,
): Promise<ProbeResult> {
  const url = `${config.baseUrl}${path}`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: authHeaders(config),
      body: JSON.stringify(body),
    });
    const text = (await res.text().catch(() => "")).slice(0, 300);
    return {
      path,
      ok: res.ok,
      status: res.status,
      bodySnippet: text || undefined,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      path,
      ok: false,
      error: message,
    };
  }
}

function smokeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function registerVerifyIngestTool(
  server: McpServer,
  _defaultConfig: McpIngestConfig,
): void {
  server.registerTool(
    "verify_ingest",
    {
      title: "Verify ingest",
      description: [
        "POST smoke event(s) to a running Tokenledger (source=smoke, hidden from dashboards).",
        "Prefer projectDir set to the consuming app workspace so URL/secret come from that project's .env — not mcp.json.",
        "Defaults to http://127.0.0.1:3000 with no secret when unset.",
      ].join(" "),
      inputSchema,
    },
    async ({
      project,
      keyLabel,
      probe,
      projectDir,
      envFile,
      baseUrl,
      ingestSecret,
    }) => {
      const { config, meta } = resolveMcpIngestConfig({
        projectDir,
        envFile,
        baseUrl,
        ingestSecret,
      });
      const label = (keyLabel?.trim() || project).trim();
      const results: ProbeResult[] = [];

      if (probe === "from-response" || probe === "both") {
        const id = smokeId("gen-smoke");
        results.push(
          await postJson(config, INGEST_ENDPOINTS.fromResponse.path, {
            adapter: "openrouter",
            project,
            keyLabel: label,
            source: "smoke",
            agent: "mcp-verify-ingest",
            response: {
              id,
              model: "anthropic/claude-sonnet-4",
              usage: {
                prompt_tokens: 11,
                completion_tokens: 7,
                cost: 0.001,
              },
            },
          }),
        );
        const imageId = smokeId("img-smoke");
        results.push(
          await postJson(config, INGEST_ENDPOINTS.fromResponse.path, {
            adapter: "openai",
            kind: "images",
            project,
            keyLabel: label,
            source: "smoke",
            agent: "mcp-verify-ingest",
            feature: "verify",
            response: {
              id: imageId,
              created: Math.floor(Date.now() / 1000),
              model: "gpt-image-1",
              data: [{ b64_json: "smoke" }],
              usage: {
                input_tokens: 3,
                output_tokens: 5,
                total_tokens: 8,
              },
            },
          }),
        );
        const embedId = smokeId("emb-smoke");
        results.push(
          await postJson(config, INGEST_ENDPOINTS.fromResponse.path, {
            adapter: "openai",
            kind: "embeddings",
            project,
            keyLabel: label,
            source: "smoke",
            agent: "mcp-verify-ingest",
            feature: "verify",
            response: {
              id: embedId,
              object: "list",
              model: "text-embedding-3-small",
              data: [{ object: "embedding", index: 0 }],
              usage: {
                prompt_tokens: 4,
                total_tokens: 4,
              },
            },
          }),
        );
      }

      if (probe === "event" || probe === "both") {
        const id = smokeId("fal-smoke");
        results.push(
          await postJson(config, INGEST_ENDPOINTS.event.path, {
            provider: "fal",
            model: "fal-ai/mcp-verify-smoke",
            project,
            keyLabel: label,
            source: "smoke",
            agent: "mcp-verify-ingest",
            feature: "verify",
            unitType: "image",
            units: 1,
            costUsd: 0,
            externalId: id,
          }),
        );
      }

      const allOk = results.every((r) => r.ok);
      const anyOk = results.some((r) => r.ok);

      const lines = [
        `# verify_ingest → ${config.baseUrl}`,
        "",
        `- Project: \`${project}\` · keyLabel: \`${label}\``,
        `- Config: ${meta.source}`,
        `- Ingest secret: ${config.ingestSecret ? "set" : "unset"}`,
        "",
        ...results.flatMap((r) => [
          `## ${r.path}`,
          r.ok
            ? `- OK (HTTP ${r.status})`
            : `- FAILED${r.status != null ? ` (HTTP ${r.status})` : ""}`,
          r.error ? `- Error: ${r.error}` : "",
          r.bodySnippet ? `- Body: \`${r.bodySnippet.replace(/\n/g, " ")}\`` : "",
          "",
        ]),
        "## Next steps",
        allOk
          ? "- Tokenledger ingest is reachable. Smoke rows stay hidden from Overview/Explore (`source=smoke`)."
          : anyOk
            ? "- Partial success — fix the failing endpoint (auth, path, or adapter body)."
            : [
                "- Could not reach Tokenledger. Check:",
                `  1. App is running at ${config.baseUrl} (\`npm run dev\`)`,
                `  2. ${INGEST_ENV.secret} on the consuming app matches a per-org ingest secret from Settings → Ingest Secret (or single-org local .env fallback; 401 → missing/mismatched secret)`,
                `  3. Pass projectDir to the consuming app (loads ${INGEST_ENV.url} + ${INGEST_ENV.secret} from .env), or use defaults for single-org open local ingest`,
              ].join("\n"),
      ].filter(Boolean);

      return {
        content: [{ type: "text" as const, text: lines.join("\n") }],
        isError: !allOk,
      };
    },
  );
}
