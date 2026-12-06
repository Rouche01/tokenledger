/**
 * MCP → Tokenledger HTTP config.
 *
 * Precedence for verify (see resolveMcpIngestConfig):
 *   1. Explicit tool args (baseUrl / ingestSecret)
 *   2. projectDir / envFile (consuming app .env)
 *   3. Process env (optional; not required in mcp.json)
 *   4. Defaults (http://127.0.0.1:3000, empty secret)
 *
 * Runtime soft-enable env belongs on the consuming app — not in mcp.json.
 */
import { INGEST_ENV } from "../src/lib/ingest/contract";

import { loadProjectEnvFiles, readEnvFile } from "./load-env-file";

export type McpIngestConfig = {
  baseUrl: string;
  /** Empty when unset — local Tokenledger may allow open ingest. */
  ingestSecret: string;
};

export type McpIngestConfigSource = {
  baseUrl: string;
  ingestSecret: string;
  /** How baseUrl / secret were resolved (for verify reports). */
  source: string;
};

export type ResolveMcpIngestConfigOptions = {
  baseUrl?: string;
  ingestSecret?: string;
  /** Consuming app root — loads `.env` then `.env.local`. */
  projectDir?: string;
  /** Explicit env file path (wins over projectDir files for loaded keys). */
  envFile?: string;
  processEnv?: NodeJS.ProcessEnv;
};

function fromEnvRecord(env: Record<string, string | undefined>): {
  baseUrl?: string;
  ingestSecret?: string;
} {
  const rawUrl = env[INGEST_ENV.url]?.trim();
  const secret = env[INGEST_ENV.secret]?.trim();
  return {
    baseUrl: rawUrl || undefined,
    ingestSecret: secret || undefined,
  };
}

export function loadMcpIngestConfig(
  env: NodeJS.ProcessEnv = process.env,
): McpIngestConfig {
  return resolveMcpIngestConfig({ processEnv: env }).config;
}

/**
 * Resolve ingest target for MCP tools (especially verify_ingest).
 */
export function resolveMcpIngestConfig(
  opts: ResolveMcpIngestConfigOptions = {},
): { config: McpIngestConfig; meta: McpIngestConfigSource } {
  const processEnv = opts.processEnv ?? process.env;
  const fromProcess = fromEnvRecord(processEnv);

  let fromFiles: { baseUrl?: string; ingestSecret?: string } = {};
  const fileSources: string[] = [];

  if (opts.projectDir?.trim()) {
    fromFiles = {
      ...fromFiles,
      ...fromEnvRecord(loadProjectEnvFiles(opts.projectDir.trim())),
    };
    fileSources.push(`projectDir=${opts.projectDir.trim()}`);
  }

  if (opts.envFile?.trim()) {
    fromFiles = {
      ...fromFiles,
      ...fromEnvRecord(readEnvFile(opts.envFile.trim())),
    };
    fileSources.push(`envFile=${opts.envFile.trim()}`);
  }

  const explicitUrl = opts.baseUrl?.trim();
  const explicitSecret = opts.ingestSecret;

  let baseUrl: string;
  let urlSource: string;
  if (explicitUrl) {
    baseUrl = explicitUrl;
    urlSource = "tool:baseUrl";
  } else if (fromFiles.baseUrl) {
    baseUrl = fromFiles.baseUrl;
    urlSource = fileSources.join("+") || "env-file";
  } else if (fromProcess.baseUrl) {
    baseUrl = fromProcess.baseUrl;
    urlSource = "process.env";
  } else {
    baseUrl = INGEST_ENV.defaultUrl;
    urlSource = "default";
  }

  let ingestSecret: string;
  let secretSource: string;
  if (explicitSecret !== undefined) {
    ingestSecret = explicitSecret.trim();
    secretSource = "tool:ingestSecret";
  } else if (fromFiles.ingestSecret !== undefined) {
    ingestSecret = fromFiles.ingestSecret;
    secretSource = fileSources.join("+") || "env-file";
  } else if (fromProcess.ingestSecret !== undefined) {
    ingestSecret = fromProcess.ingestSecret;
    secretSource = "process.env";
  } else {
    ingestSecret = "";
    secretSource = "default";
  }

  baseUrl = baseUrl.replace(/\/+$/, "");

  return {
    config: { baseUrl, ingestSecret },
    meta: {
      baseUrl,
      ingestSecret,
      source: `url=${urlSource}; secret=${secretSource}`,
    },
  };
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
