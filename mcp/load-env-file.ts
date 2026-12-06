/**
 * Minimal .env reader for MCP verify (no dotenv dependency).
 * Supports KEY=VALUE, optional quotes, ignores comments/blank lines.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export function parseEnvFile(contents: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/** Read one file; missing file → {}. */
export function readEnvFile(path: string): Record<string, string> {
  try {
    return parseEnvFile(readFileSync(path, "utf8"));
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? (err as { code?: string }).code
        : undefined;
    if (code === "ENOENT") return {};
    throw err;
  }
}

/**
 * Load project env Next-style: `.env` then `.env.local` (local wins).
 */
export function loadProjectEnvFiles(projectDir: string): Record<string, string> {
  const root = resolve(projectDir);
  const base = readEnvFile(resolve(root, ".env"));
  const local = readEnvFile(resolve(root, ".env.local"));
  return { ...base, ...local };
}
