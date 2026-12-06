/**
 * Tokenledger ingest setup MCP (in-repo stdio).
 *
 *   npm run mcp
 *
 * Cursor mcp.json — bare config (no env block). Secrets live on the consuming
 * app; verify_ingest takes projectDir to load that app's .env.
 *
 * HTTP (later — shared factory, different transport):
 *   TOKENLEDGER_MCP_TRANSPORT=http npm run mcp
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
