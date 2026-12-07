import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { organization } from "@/db/auth-schema";
import { requireActiveOrgForApi } from "@/lib/auth/org";
import {
  getOrgIngestSecretMeta,
  revokeOrgIngestSecret,
  rotateOrgIngestSecret,
} from "@/lib/ingest/secrets";

function canManageSecret(role: string): boolean {
  return role === "owner" || role === "admin";
}

/** GET — inspect active org's ingest secret status (prefix + timestamps only). */
export async function GET() {
  const auth = await requireActiveOrgForApi();
  if (!auth.ok) return auth.response;

  const org = db
    .select({ id: organization.id, name: organization.name, slug: organization.slug })
    .from(organization)
    .where(eq(organization.id, auth.organizationId))
    .get();
  const meta = getOrgIngestSecretMeta(auth.organizationId);

  return NextResponse.json({
    ok: true,
    organization: org ?? { id: auth.organizationId, name: "Organization", slug: "" },
    canManage: canManageSecret(auth.role),
    configured: meta.configured,
    prefix: meta.prefix,
    rotatedAt: meta.rotatedAt?.toISOString() ?? null,
    lastUsedAt: meta.lastUsedAt?.toISOString() ?? null,
  });
}

/** POST — generate or rotate the active org's ingest secret (plaintext shown once). */
export async function POST() {
  const auth = await requireActiveOrgForApi();
  if (!auth.ok) return auth.response;

  if (!canManageSecret(auth.role)) {
    return NextResponse.json(
      { error: "Only organization owners or admins can manage ingest secrets." },
      { status: 403 },
    );
  }

  const rotated = rotateOrgIngestSecret(auth.organizationId);
  return NextResponse.json({
    ok: true,
    secret: rotated.secret,
    prefix: rotated.prefix,
    rotatedAt: rotated.rotatedAt.toISOString(),
  });
}

/** DELETE — revoke the active org's ingest secret. */
export async function DELETE() {
  const auth = await requireActiveOrgForApi();
  if (!auth.ok) return auth.response;

  if (!canManageSecret(auth.role)) {
    return NextResponse.json(
      { error: "Only organization owners or admins can manage ingest secrets." },
      { status: 403 },
    );
  }

  const revoked = revokeOrgIngestSecret(auth.organizationId);
  return NextResponse.json({ ok: true, revoked });
}
