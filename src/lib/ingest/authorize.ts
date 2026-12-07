import { asc, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { organization } from "@/db/auth-schema";
import { orgIngestSecrets } from "@/db/schema";

import { resolveOrgByIngestSecret, safeSecretEqual } from "./secrets";

export type IngestAuthMode = "org_secret" | "env_fallback" | "open_dev";

export type IngestAuthResult =
  | { ok: true; organizationId: string; mode: IngestAuthMode }
  | { ok: false; response: NextResponse };

function extractPresentedSecret(req: Request): string | null {
  const auth = req.headers.get("authorization")?.trim() ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const header = req.headers.get("x-tokenledger-ingest-secret")?.trim() ?? "";
  if (header) return header;
  return null;
}

function getSingleOrgSummary(): { count: number; singleOrgId: string | null } {
  const rows = db
    .select({ id: organization.id })
    .from(organization)
    .orderBy(asc(organization.createdAt))
    .limit(2)
    .all();

  if (rows.length === 1) {
    return { count: 1, singleOrgId: rows[0]!.id };
  }
  return { count: rows.length, singleOrgId: null };
}

function hasAnyOrgIngestSecret(): boolean {
  const row = db
    .select({ count: sql<number>`count(*)` })
    .from(orgIngestSecrets)
    .get();
  return (row?.count ?? 0) > 0;
}

/**
 * Authorize an HTTP ingest request and resolve its target `organizationId`.
 *
 * Resolution order:
 * 1. Per-org ingest secret (`org_ingest_secrets`) — primary, works for any org count.
 * 2. Global `TOKENLEDGER_INGEST_SECRET` env var — single-org local dev fallback ONLY
 *    (automatically rejected when 2+ organizations exist).
 * 3. Open local dev (no secret) — ONLY when 1 org exists, no global env secret is set,
 *    and no per-org ingest secret has been generated yet.
 */
export function authorizeIngest(req: Request): IngestAuthResult {
  const presented = extractPresentedSecret(req);
  const envSecret = process.env.TOKENLEDGER_INGEST_SECRET?.trim() || null;

  if (presented) {
    const orgId = resolveOrgByIngestSecret(presented);
    if (orgId) {
      return { ok: true, organizationId: orgId, mode: "org_secret" };
    }

    const { count, singleOrgId } = getSingleOrgSummary();
    if (envSecret && safeSecretEqual(presented, envSecret)) {
      if (count === 1 && singleOrgId) {
        return { ok: true, organizationId: singleOrgId, mode: "env_fallback" };
      }
      if (count > 1) {
        return {
          ok: false,
          response: NextResponse.json(
            {
              error:
                "Global TOKENLEDGER_INGEST_SECRET fallback is disabled in multi-org mode. Generate a per-org ingest secret in Settings → Ingest Secret.",
            },
            { status: 401 },
          ),
        };
      }
      return {
        ok: false,
        response: NextResponse.json(
          { error: "No organization configured. Run npm run auth:bootstrap-owner first." },
          { status: 503 },
        ),
      };
    }

    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  // No secret header supplied — only allow open local dogfood when strictly single-org
  // and neither env secret nor per-org secret is configured.
  const { count, singleOrgId } = getSingleOrgSummary();
  if (count === 1 && singleOrgId && !envSecret && !hasAnyOrgIngestSecret()) {
    return { ok: true, organizationId: singleOrgId, mode: "open_dev" };
  }

  const message =
    count > 1
      ? "Ingest secret required. Generate a per-org ingest secret in Settings → Ingest Secret."
      : "Unauthorized";

  return {
    ok: false,
    response: NextResponse.json({ error: message }, { status: 401 }),
  };
}
