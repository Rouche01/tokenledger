import { eq } from "drizzle-orm";

import { IngestSecretCard } from "@/components/connections/ingest-secret-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { organization } from "@/db/auth-schema";
import { listOrgMembersAndInvites } from "@/lib/auth/invitations";
import { requireActiveOrgForPage } from "@/lib/auth/org";
import { INGEST_ENV } from "@/lib/ingest/contract";
import { getOrgIngestSecretMeta } from "@/lib/ingest/secrets";

import { TeamInvitesCard } from "./team-invites-card";

function capitalize(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

const SECTIONS = [
  { id: "general", label: "General" },
  { id: "team", label: "Team & Invites" },
  { id: "ingest-secret", label: "Ingest Secret" },
] as const;

export async function SettingsView() {
  const { organizationId, role, session } = await requireActiveOrgForPage();

  const orgRow = db
    .select({
      name: organization.name,
      slug: organization.slug,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .get();

  const organizationName = orgRow?.name ?? "Organization";
  const organizationSlug = orgRow?.slug ?? "";
  const canManage = role === "owner" || role === "admin";

  const { members, invitations } = listOrgMembersAndInvites(organizationId);
  const ingestMeta = getOrgIngestSecretMeta(organizationId);

  const appBaseUrl = (
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.TOKENLEDGER_URL?.trim() ||
    INGEST_ENV.defaultUrl
  ).replace(/\/$/, "");

  const userName = session.user.name?.trim() || session.user.email;
  const userEmail = session.user.email;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
          <Badge variant="outline">
            {organizationName} · {capitalize(role)}
          </Badge>
        </div>
        <p className="text-base text-muted-foreground">
          Manage your workspace, team invitations, and machine ingest
          credentials.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[200px_1fr] lg:items-start">
        <nav
          aria-label="Settings sections"
          className="hidden flex-col gap-1 lg:sticky lg:top-20 lg:flex"
        >
          {SECTIONS.map((s, idx) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className={
                idx === 0
                  ? "rounded-md bg-secondary/70 px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                  : "rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              }
            >
              {s.label}
            </a>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-10">
          <section id="general" className="scroll-mt-24 flex flex-col gap-3">
            <div>
              <h2 className="text-lg font-semibold">Account & Organization</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Active signed-in profile and organization scope
              </p>
            </div>
            <Card className="p-0 shadow-xs">
              <CardContent className="grid grid-cols-1 gap-6 p-5 sm:grid-cols-2 sm:p-6">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Signed in
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {userName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {userEmail}
                  </span>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{capitalize(role)}</Badge>
                    <Badge variant="outline">Invite-only</Badge>
                  </div>
                </div>

                <div className="flex flex-col gap-1 border-t border-border pt-4 sm:border-t-0 sm:border-l sm:pl-6 sm:pt-0">
                  <span className="text-xs font-medium text-muted-foreground">
                    Organization
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {organizationName}
                  </span>
                  {organizationSlug ? (
                    <span className="font-mono text-xs text-muted-foreground">
                      {organizationSlug}
                    </span>
                  ) : null}
                  <p className="mt-2 text-xs text-muted-foreground">
                    Providers, usage events, balances, budgets, and alerts are
                    strictly isolated to this organization.
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          <section id="team" className="scroll-mt-24 flex flex-col gap-3">
            <div>
              <h2 className="text-lg font-semibold">Team & Invites</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Invite-only workspace access — public self-serve signup is
                disabled
              </p>
            </div>
            <TeamInvitesCard
              canManage={canManage}
              appBaseUrl={appBaseUrl}
              initialMembers={members.map((m) => ({
                id: m.id,
                userId: m.userId,
                name: m.name,
                email: m.email,
                role: m.role,
                createdAtIso: m.createdAt.toISOString(),
              }))}
              initialInvitations={invitations.map((inv) => ({
                id: inv.id,
                email: inv.email,
                role: inv.role,
                expiresAtIso: inv.expiresAt.toISOString(),
                invitePath: `/invite/${inv.id}`,
              }))}
            />
          </section>

          <section
            id="ingest-secret"
            className="scroll-mt-24 flex flex-col gap-3"
          >
            <div>
              <h2 className="text-lg font-semibold">Ingest Secret</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Per-organization bearer secret for external apps and MCP{" "}
                <span className="font-mono text-xs">verify_ingest</span>
              </p>
            </div>
            <IngestSecretCard
              organizationName={organizationName}
              canManage={canManage}
              initialConfigured={ingestMeta.configured}
              initialPrefix={ingestMeta.prefix}
              initialRotatedAtIso={ingestMeta.rotatedAt?.toISOString() ?? null}
              initialLastUsedAtIso={ingestMeta.lastUsedAt?.toISOString() ?? null}
              ingestBaseUrl={appBaseUrl}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
