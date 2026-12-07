import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { orgIngestSecrets } from "@/db/schema";

const SECRET_PREFIX = "tl_ing_";

export type OrgIngestSecretMeta = {
  configured: boolean;
  prefix: string | null;
  rotatedAt: Date | null;
  lastUsedAt: Date | null;
};

export type RotatedOrgIngestSecret = {
  /** Plaintext bearer secret — return once to the user, never persist. */
  secret: string;
  prefix: string;
  rotatedAt: Date;
};

/** Generate a high-entropy per-org ingest secret (`tl_ing_<32 random bytes>`). */
export function generateIngestSecretValue(): string {
  return `${SECRET_PREFIX}${randomBytes(32).toString("base64url")}`;
}

/** Deterministic SHA-256 hex digest used for indexed lookup & storage. */
export function hashIngestSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

/** Constant-time equality on arbitrary UTF-8 strings (via SHA-256 digest). */
export function safeSecretEqual(a: string, b: string): boolean {
  const digestA = createHash("sha256").update(a, "utf8").digest();
  const digestB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(digestA, digestB);
}

/** Display hint safe to show in Connections UI (never reveals full token). */
function displayPrefix(secret: string): string {
  return secret.slice(0, SECRET_PREFIX.length + 8);
}

/** Read current ingest secret metadata for one organization (never returns hash). */
export function getOrgIngestSecretMeta(
  organizationId: string,
): OrgIngestSecretMeta {
  const row = db
    .select({
      secretPrefix: orgIngestSecrets.secretPrefix,
      rotatedAt: orgIngestSecrets.rotatedAt,
      lastUsedAt: orgIngestSecrets.lastUsedAt,
    })
    .from(orgIngestSecrets)
    .where(eq(orgIngestSecrets.organizationId, organizationId))
    .get();

  if (!row) {
    return {
      configured: false,
      prefix: null,
      rotatedAt: null,
      lastUsedAt: null,
    };
  }

  return {
    configured: true,
    prefix: row.secretPrefix,
    rotatedAt: row.rotatedAt,
    lastUsedAt: row.lastUsedAt,
  };
}

/** Generate or rotate an organization's ingest secret; plaintext returned once. */
export function rotateOrgIngestSecret(
  organizationId: string,
): RotatedOrgIngestSecret {
  const secret = generateIngestSecretValue();
  const secretHash = hashIngestSecret(secret);
  const prefix = displayPrefix(secret);
  const now = new Date();

  const existing = db
    .select({ id: orgIngestSecrets.id })
    .from(orgIngestSecrets)
    .where(eq(orgIngestSecrets.organizationId, organizationId))
    .get();

  if (existing) {
    db.update(orgIngestSecrets)
      .set({
        secretHash,
        secretPrefix: prefix,
        rotatedAt: now,
        lastUsedAt: null,
      })
      .where(eq(orgIngestSecrets.id, existing.id))
      .run();
  } else {
    db.insert(orgIngestSecrets)
      .values({
        organizationId,
        secretHash,
        secretPrefix: prefix,
        createdAt: now,
        rotatedAt: now,
      })
      .run();
  }

  return { secret, prefix, rotatedAt: now };
}

/** Revoke (delete) an organization's ingest secret. Returns true if removed. */
export function revokeOrgIngestSecret(organizationId: string): boolean {
  const result = db
    .delete(orgIngestSecrets)
    .where(eq(orgIngestSecrets.organizationId, organizationId))
    .run();
  return result.changes > 0;
}

/**
 * Resolve a raw bearer secret to its owning `organizationId`, updating
 * `lastUsedAt` on match. Returns `null` if no org secret matches.
 */
export function resolveOrgByIngestSecret(rawSecret: string): string | null {
  const trimmed = rawSecret.trim();
  if (!trimmed) return null;

  const candidateHash = hashIngestSecret(trimmed);
  const row = db
    .select({
      id: orgIngestSecrets.id,
      organizationId: orgIngestSecrets.organizationId,
      secretHash: orgIngestSecrets.secretHash,
    })
    .from(orgIngestSecrets)
    .where(eq(orgIngestSecrets.secretHash, candidateHash))
    .get();

  if (!row) return null;

  const expectedBuf = Buffer.from(row.secretHash, "hex");
  const candidateBuf = Buffer.from(candidateHash, "hex");
  if (
    expectedBuf.length !== candidateBuf.length ||
    !timingSafeEqual(expectedBuf, candidateBuf)
  ) {
    return null;
  }

  try {
    db.update(orgIngestSecrets)
      .set({ lastUsedAt: new Date() })
      .where(eq(orgIngestSecrets.id, row.id))
      .run();
  } catch {
    /* best-effort timestamp update; never fail ingest */
  }

  return row.organizationId;
}
