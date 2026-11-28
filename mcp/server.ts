/**
 * Tokenledger ingest setup MCP (stdio).
 *
 *   npm run mcp
 *
 * Cursor mcp.json env:
 *   TOKENLEDGER_URL=http://127.0.0.1:3000
 *   TOKENLEDGER_INGEST_SECRET=…   (optional if server allows open ingest)
 */
import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createTokenledgerIngestServer } from "./create-server";

serveStdio(() => createTokenledgerIngestServer());
