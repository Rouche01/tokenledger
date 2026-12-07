import { McpServer } from "@modelcontextprotocol/server";

import { INGEST_ENV } from "../src/lib/ingest/contract";

import { loadMcpIngestConfig, type McpIngestConfig } from "./config";
import { registerIngestContractTool } from "./tools/ingest-contract";
import { registerScaffoldIngestHelperTool } from "./tools/scaffold-helper";
import { registerVerifyIngestTool } from "./tools/verify-ingest";

/** Build the Tokenledger ingest MCP server (stdio or future HTTP). */
export function createTokenledgerIngestServer(
  config: McpIngestConfig = loadMcpIngestConfig(),
): McpServer {
  const secretNote = config.ingestSecret
    ? `${INGEST_ENV.secret} is set`
    : `${INGEST_ENV.secret} is unset (only open in single-org local dev without an org ingest secret)`;

  const server = new McpServer(
    {
      name: "tokenledger-ingest",
      version: "0.1.0",
    },
    {
      instructions: [
        "Help wire tagged ingest into apps against a running Tokenledger instance.",
        `Process defaults: ${config.baseUrl} (${secretNote}).`,
        "Do not add a runtime Tokenledger npm package — soft-enable fetch helpers only.",
        "Generate a per-org ingest secret on Tokenledger Settings → Ingest Secret, then put TOKENLEDGER_URL + TOKENLEDGER_INGEST_SECRET on the consuming app (not in mcp.json).",
        "Flow: ingest_contract → scaffold_ingest_helper → verify_ingest (smoke).",
        "For verify_ingest, pass projectDir=consuming app root so URL/secret load from that project's .env / .env.local.",
      ].join(" "),
    },
  );

  registerIngestContractTool(server, config);
  registerScaffoldIngestHelperTool(server);
  registerVerifyIngestTool(server, config);

  return server;
}
