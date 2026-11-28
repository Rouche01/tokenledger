import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import {
  formatIngestContractMarkdown,
  getIngestContract,
} from "../../src/lib/ingest/contract";

import type { McpIngestConfig } from "../config";

const inputSchema = z.object({
  format: z
    .enum(["markdown", "json"])
    .default("markdown")
    .describe("markdown brief for agents, or raw JSON contract"),
});

export function registerIngestContractTool(
  server: McpServer,
  config: McpIngestConfig,
): void {
  server.registerTool(
    "ingest_contract",
    {
      title: "Ingest contract",
      description:
        "Return the Tokenledger tagged-ingest API contract (endpoints, auth, adapters, tags, unitTypes, soft-enable rules, non-goals). Use before scaffolding helpers or posting smoke events.",
      inputSchema,
    },
    async ({ format }) => {
      const contract = getIngestContract();
      const payload =
        format === "json"
          ? JSON.stringify(
              {
                ...contract,
                mcpTarget: {
                  baseUrl: config.baseUrl,
                  ingestSecretConfigured: Boolean(config.ingestSecret),
                },
              },
              null,
              2,
            )
          : [
              formatIngestContractMarkdown(contract),
              "",
              "## This MCP process",
              "",
              `- Base URL: \`${config.baseUrl}\``,
              `- Ingest secret: ${config.ingestSecret ? "configured" : "unset"}`,
            ].join("\n");

      return {
        content: [{ type: "text" as const, text: payload }],
      };
    },
  );
}
