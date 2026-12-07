import { NextResponse } from "next/server";

import { revokeOrgInvitation } from "@/lib/auth/invitations";
import { requireActiveOrgForApi } from "@/lib/auth/org";

function canManageInvites(role: string): boolean {
  return role === "owner" || role === "admin";
}

/** DELETE — revoke a pending invitation belonging to the active organization. */
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireActiveOrgForApi();
  if (!auth.ok) return auth.response;

  if (!canManageInvites(auth.role)) {
    return NextResponse.json(
      { error: "Only organization owners or admins can revoke invitations." },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  const revoked = revokeOrgInvitation({
    organizationId: auth.organizationId,
    invitationId: id,
  });

  if (!revoked) {
    return NextResponse.json(
      { error: "Invitation not found or already resolved." },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, revoked: true });
}
