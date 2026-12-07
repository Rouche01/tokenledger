import { NextResponse } from "next/server";
import { z } from "zod";

import {
  createOrgInvitation,
  INVITE_ROLES,
  InviteError,
  listOrgMembersAndInvites,
} from "@/lib/auth/invitations";
import { requireActiveOrgForApi } from "@/lib/auth/org";

const createInviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(INVITE_ROLES).default("member"),
});

function canManageInvites(role: string): boolean {
  return role === "owner" || role === "admin";
}

/** GET — list members and active pending invitations for the active organization. */
export async function GET() {
  const auth = await requireActiveOrgForApi();
  if (!auth.ok) return auth.response;

  const { members, invitations } = listOrgMembersAndInvites(auth.organizationId);
  return NextResponse.json({
    ok: true,
    canManage: canManageInvites(auth.role),
    members: members.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
    invitations: invitations.map((inv) => ({
      ...inv,
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString(),
      invitePath: `/invite/${inv.id}`,
    })),
  });
}

/** POST — create a 7-day invitation link for an email (owner/admin only). */
export async function POST(req: Request) {
  const auth = await requireActiveOrgForApi();
  if (!auth.ok) return auth.response;

  if (!canManageInvites(auth.role)) {
    return NextResponse.json(
      { error: "Only organization owners or admins can invite members." },
      { status: 403 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createInviteSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email address and role." },
      { status: 400 },
    );
  }

  try {
    const created = createOrgInvitation({
      organizationId: auth.organizationId,
      inviterId: auth.userId,
      email: parsed.data.email,
      role: parsed.data.role,
    });
    return NextResponse.json(
      {
        ok: true,
        invitation: {
          ...created,
          expiresAt: created.expiresAt.toISOString(),
          createdAt: created.createdAt.toISOString(),
          invitePath: `/invite/${created.id}`,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof InviteError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
