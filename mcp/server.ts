/**
 * Tokenledger ingest setup MCP.
 *
 * Stdio (default — Cursor spawns this process):
 *   npm run mcp
 *
 * HTTP (later — same tool factory, different transport):
 *   TOKENLEDGER_MCP_TRANSPORT=http npm run mcp
 *   → see startHttp() once implemented
 *
 * Cursor mcp.json env (stdio):
 *   TOKENLEDGER_URL=http://127.0.0.1:3000
 *   TOKENLEDGER_INGEST_SECRET=…   (optional if server allows open ingest)
 */
import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createTokenledgerIngestServer } from "./create-server";

function buildServer() {
  return createTokenledgerIngestServer();
}

const transport = (
  process.env.TOKENLEDGER_MCP_TRANSPORT ?? "stdio"
).toLowerCase();

if (transport === "stdio") {
  serveStdio(buildServer);
} else if (transport === "http") {
  // Shared factory is ready; mount createMcpHandler(buildServer) when we add HTTP.
  throw new Error(
    "TOKENLEDGER_MCP_TRANSPORT=http is not implemented yet. Use stdio (default) for now.",
  );
} else {
  throw new Error(
    `Unknown TOKENLEDGER_MCP_TRANSPORT=${transport}. Use "stdio" or "http".`,
  );
}
