import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { INGEST_ENDPOINTS } from "../../src/lib/ingest/contract";

import { authHeaders, type McpIngestConfig } from "../config";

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
  config: McpIngestConfig,
): void {
  server.registerTool(
    "verify_ingest",
    {
      title: "Verify ingest",
      description:
        "POST smoke event(s) to a running Tokenledger (source=smoke, hidden from dashboards). Checks reachability and auth for /api/ingest/from-response and/or /api/ingest.",
      inputSchema,
    },
    async ({ project, keyLabel, probe }) => {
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
        `- Ingest secret on MCP: ${config.ingestSecret ? "set" : "unset"}`,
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
                "  2. TOKENLEDGER_INGEST_SECRET matches (401 → secret mismatch)",
                "  3. TOKENLEDGER_URL on this MCP process points at that instance",
              ].join("\n"),
      ].filter(Boolean);

      return {
        content: [{ type: "text" as const, text: lines.join("\n") }],
        isError: !allOk,
      };
    },
  );
}
