import { McpServer } from "@modelcontextprotocol/server";

import { INGEST_ENV } from "../src/lib/ingest/contract";

import { loadMcpIngestConfig, type McpIngestConfig } from "./config";

/**
 * Build the Tokenledger ingest MCP server.
 * Tools (`ingest_contract`, `scaffold_ingest_helper`, `verify_ingest`) register here as they land.
 */
export function createTokenledgerIngestServer(
  config: McpIngestConfig = loadMcpIngestConfig(),
): McpServer {
  const secretNote = config.ingestSecret
    ? `${INGEST_ENV.secret} is set`
    : `${INGEST_ENV.secret} is unset (open ingest if the server also has no secret)`;

  const server = new McpServer(
    {
      name: "tokenledger-ingest",
      version: "0.1.0",
    },
    {
      instructions: [
        "Help wire tagged ingest into apps against a running Tokenledger instance.",
        `Target: ${config.baseUrl} (${secretNote}).`,
        "Do not add a runtime Tokenledger npm package — soft-enable fetch helpers only.",
        "Tools: ingest_contract, scaffold_ingest_helper, verify_ingest (landing next).",
      ].join(" "),
    },
  );

  return server;
}
