import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import {
  scaffoldIngestHelper,
  type ScaffoldFramework,
  type ScaffoldLanguage,
} from "../scaffold/templates";

const inputSchema = z.object({
  language: z
    .enum(["ts", "py"])
    .default("ts")
    .describe("TypeScript (default) or Python helper"),
  project: z
    .string()
    .min(1)
    .describe("Default project tag (e.g. stylens, jobsync)"),
  keyLabel: z
    .string()
    .min(1)
    .describe("Default Connections keyLabel (often same as project)"),
  framework: z
    .enum(["node", "cloudflare-worker"])
    .optional()
    .describe("TS only: node (default) or cloudflare-worker (waitUntil)"),
});

export function registerScaffoldIngestHelperTool(server: McpServer): void {
  server.registerTool(
    "scaffold_ingest_helper",
    {
      title: "Scaffold ingest helper",
      description:
        "Emit a copy-paste soft-enable Tokenledger ingest helper (fetch/httpx only — no Tokenledger package). Includes ingestFromResponse + ingestFal, fire-and-forget.",
      inputSchema,
    },
    async ({ language, project, keyLabel, framework }) => {
      const code = scaffoldIngestHelper({
        language: language as ScaffoldLanguage,
        project,
        keyLabel,
        framework: framework as ScaffoldFramework | undefined,
      });

      const fence = language === "py" ? "python" : "typescript";
      const hint =
        language === "ts" && framework === "cloudflare-worker"
          ? "Pass `ctx` from the Worker handler into ingest* so waitUntil keeps the isolate alive."
          : "Call createTokenledgerService(env) once; if null, skip ingest at call sites.";

      const text = [
        `# Soft-enable helper (${language}${framework ? `, ${framework}` : ""})`,
        "",
        hint,
        "",
        "Drop into your app. Soft-enables when TOKENLEDGER_URL + TOKENLEDGER_INGEST_SECRET are set.",
        "",
        "```" + fence,
        code.trimEnd(),
        "```",
      ].join("\n");

      return {
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
