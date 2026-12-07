"use client";

import { Check, Copy, Link2, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export type MemberItem = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  createdAtIso: string;
};

export type InvitationItem = {
  id: string;
  email: string;
  role: string;
  expiresAtIso: string;
  invitePath: string;
};

type Props = {
  canManage: boolean;
  appBaseUrl: string;
  initialMembers: MemberItem[];
  initialInvitations: InvitationItem[];
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function capitalize(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

export function TeamInvitesCard({
  canManage,
  appBaseUrl,
  initialMembers,
  initialInvitations,
}: Props) {
  const [members] = useState<MemberItem[]>(initialMembers);
  const [invitations, setInvitations] =
    useState<InvitationItem[]>(initialInvitations);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [busy, setBusy] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latestInvite, setLatestInvite] = useState<InvitationItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function buildInviteUrl(invitePath: string): string {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : appBaseUrl;
    return `${origin.replace(/\/$/, "")}${invitePath}`;
  }

  async function copyInvite(inv: InvitationItem) {
    try {
      await navigator.clipboard.writeText(buildInviteUrl(inv.invitePath));
      setCopiedId(inv.id);
      setTimeout(
        () => setCopiedId((cur) => (cur === inv.id ? null : cur)),
        2000,
      );
    } catch {
      setError("Could not copy invite link to clipboard.");
    }
  }

  async function onCreateInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/org/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Could not create invite (${res.status})`);
        return;
      }
      const created: InvitationItem = {
        id: data.invitation.id,
        email: data.invitation.email,
        role: data.invitation.role,
        expiresAtIso: data.invitation.expiresAt,
        invitePath: data.invitation.invitePath,
      };
      setInvitations((prev) => [
        created,
        ...prev.filter((i) => i.email !== created.email),
      ]);
      setLatestInvite(created);
      setEmail("");
    } catch {
      setError("Network error while creating invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(id: string) {
    setError(null);
    setRevokingId(id);
    try {
      const res = await fetch(`/api/org/invitations/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Could not revoke invite (${res.status})`);
        return;
      }
      setInvitations((prev) => prev.filter((i) => i.id !== id));
      setLatestInvite((cur) => (cur?.id === id ? null : cur));
    } catch {
      setError("Network error while revoking invitation.");
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {canManage ? (
        <Card className="p-0 shadow-xs">
          <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
            <form
              onSubmit={onCreateInvite}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <label
                  htmlFor="invite-email"
                  className="text-xs font-medium text-foreground"
                >
                  Email
                </label>
                <Input
                  id="invite-email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:w-32">
                <label
                  htmlFor="invite-role"
                  className="text-xs font-medium text-foreground"
                >
                  Role
                </label>
                <select
                  id="invite-role"
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value === "admin" ? "admin" : "member")
                  }
                  disabled={busy}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <Button
                type="submit"
                disabled={busy}
                className="w-full shrink-0 sm:w-auto"
              >
                <UserPlus className="size-3.5" />
                {busy ? "Creating…" : "Create invite link"}
              </Button>
            </form>

            <p className="text-xs text-muted-foreground">
              Invite-only · link expires in 7 days · no email is sent
              automatically.
            </p>

            {latestInvite ? (
              <div className="flex flex-col gap-2 rounded-md border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Link2 className="size-3.5 text-primary" />
                    Invite link ready for {latestInvite.email}
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-foreground">
                    {latestInvite.invitePath}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Expires {formatDate(latestInvite.expiresAtIso)} · share this
                    URL directly with the recipient.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyInvite(latestInvite)}
                  className="shrink-0 self-start sm:self-center"
                >
                  {copiedId === latestInvite.id ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  {copiedId === latestInvite.id ? "Copied" : "Copy link"}
                </Button>
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only organization owners or admins can invite new members.
        </p>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Members ({members.length})
        </h3>
        <Card className="overflow-hidden p-0 shadow-xs">
          <div className="divide-y divide-border">
            <div className="hidden grid-cols-[1fr_110px_130px] gap-4 bg-muted/30 px-5 py-2.5 text-xs font-medium text-muted-foreground sm:grid">
              <span>Member</span>
              <span>Role</span>
              <span className="text-right">Joined</span>
            </div>
            {members.map((m) => (
              <div
                key={m.id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:grid sm:grid-cols-[1fr_110px_130px] sm:items-center sm:gap-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {m.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {m.email}
                  </p>
                </div>
                <div>
                  <Badge variant="secondary">{capitalize(m.role)}</Badge>
                </div>
                <div className="text-xs text-muted-foreground sm:text-right">
                  {formatDate(m.createdAtIso)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Pending invitations ({invitations.length})
        </h3>
        {invitations.length === 0 ? (
          <Card className="p-0 shadow-xs">
            <CardContent className="px-5 py-4 text-sm text-muted-foreground">
              No pending invitations.
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden p-0 shadow-xs">
            <div className="divide-y divide-border">
              <div className="hidden grid-cols-[1fr_100px_120px_168px] gap-4 bg-muted/30 px-5 py-2.5 text-xs font-medium text-muted-foreground sm:grid">
                <span>Email</span>
                <span>Role</span>
                <span>Expires</span>
                <span className="text-right">Actions</span>
              </div>
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:grid sm:grid-cols-[1fr_100px_120px_168px] sm:items-center sm:gap-4"
                >
                  <p className="truncate text-sm font-medium text-foreground">
                    {inv.email}
                  </p>
                  <div>
                    <Badge variant="secondary">{capitalize(inv.role)}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(inv.expiresAtIso)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void copyInvite(inv)}
                    >
                      {copiedId === inv.id ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      {copiedId === inv.id ? "Copied" : "Copy link"}
                    </Button>
                    {canManage ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={revokingId === inv.id}
                        onClick={() => void onRevoke(inv.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
