/**
 * MCP → Tokenledger HTTP config (stdio server process env).
 * Same vars apps use for soft-enable ingest.
 */
import { INGEST_ENV } from "../src/lib/ingest/contract";

export type McpIngestConfig = {
  baseUrl: string;
  /** Empty when unset — local Tokenledger may allow open ingest. */
  ingestSecret: string;
};

export function loadMcpIngestConfig(
  env: NodeJS.ProcessEnv = process.env,
): McpIngestConfig {
  const rawUrl = env[INGEST_ENV.url]?.trim() || INGEST_ENV.defaultUrl;
  const baseUrl = rawUrl.replace(/\/+$/, "");
  const ingestSecret = env[INGEST_ENV.secret]?.trim() ?? "";
  return { baseUrl, ingestSecret };
}

export function authHeaders(config: McpIngestConfig): HeadersInit {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (config.ingestSecret) {
    headers.authorization = `Bearer ${config.ingestSecret}`;
  }
  return headers;
}
