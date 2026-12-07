import { eq } from "drizzle-orm";
import Link from "next/link";
import { Plus } from "lucide-react";

import { db } from "@/db";
import { organization } from "@/db/auth-schema";
import { getLatestBalances } from "@/lib/analytics/spend";
import { requireActiveOrgForPage } from "@/lib/auth/org";
import { INGEST_ENV } from "@/lib/ingest/contract";
import { getOrgIngestSecretMeta } from "@/lib/ingest/secrets";
import { formatUsd } from "@/lib/money";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { IngestSecretCard } from "./ingest-secret-card";
import {
  DisconnectPlaceholder,
  ManualBalanceControls,
  ReplaceKeyButton,
  SyncKeyButton,
} from "./key-actions";
import { ConnectionMetaLine } from "./sync-meta";

type Conn = Awaited<ReturnType<typeof getLatestBalances>>[number];

const CATALOG = [
  { slug: "openrouter", title: "OpenRouter", hint: "Usage + prepaid credits · management key unlocks per-model /activity." },
  { slug: "openai", title: "OpenAI", hint: "Admin key · org costs sync." },
  { slug: "anthropic", title: "Anthropic", hint: "Admin key · cost report." },
  { slug: "gemini", title: "Gemini", hint: "Key verify only · spend via ingest for now." },
  { slug: "fal", title: "Fal", hint: "Billing events · stylens vision (grounding / segment / matte / packshot / tryon)." },
  { slug: "replicate", title: "Replicate", hint: "Key verify only · spend via tagged ingest (image/embed)." },
  { slug: "jina", title: "Jina", hint: "Key verify only · embed spend via tagged ingest." },
  { slug: "deepseek", title: "DeepSeek", hint: "Prepaid USD balance · chat via from-response." },
] as const;

const PLACEHOLDERS: Record<string, string> = {
  openrouter: "sk-or-v1-… or management key",
  openai: "sk-admin-…",
  anthropic: "sk-ant-admin01-…",
  gemini: "AIza…",
  fal: "fal key (billing:usage:read)",
  replicate: "r8_…",
  jina: "jina_…",
  deepseek: "sk-…",
};

export async function ConnectionsView() {
  const { organizationId, role } = await requireActiveOrgForPage();
  const orgRow = db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .get();
  const organizationName = orgRow?.name ?? "Organization";
  const balances = await getLatestBalances(organizationId);
  const connected = balances.filter((b) => b.hasKey);
  const bySlug = (slug: string) => connected.filter((b) => b.slug === slug);
  const ingestMeta = getOrgIngestSecretMeta(organizationId);
  const ingestBaseUrl = (
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.TOKENLEDGER_URL?.trim() ||
    INGEST_ENV.defaultUrl
  ).replace(/\/$/, "");
  const canManageIngestSecret = role === "owner" || role === "admin";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">
              Connections
            </h1>
            <Badge variant="outline">Local-first</Badge>
          </div>
          <p className="text-base text-muted-foreground">
            Encrypted keys stay local · sync pulls usage into Tokenledger
          </p>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Keys never leave this machine. Connect a provider once, then sync
            usage and balances when you need them.
          </p>
        </div>
        <Link
          href="/connections/add"
          className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 sm:w-auto"
        >
          <Plus className="size-4" />
          Add provider
        </Link>
      </section>

      <section className="flex flex-col gap-3">
        <div className="border-b border-border pb-3">
          <h2 className="text-lg font-semibold">Tagged ingest</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Per-organization bearer secret for external apps and MCP{" "}
            <span className="font-mono text-xs">verify_ingest</span>
          </p>
        </div>
        <IngestSecretCard
          organizationName={organizationName}
          canManage={canManageIngestSecret}
          initialConfigured={ingestMeta.configured}
          initialPrefix={ingestMeta.prefix}
          initialRotatedAtIso={ingestMeta.rotatedAt?.toISOString() ?? null}
          initialLastUsedAtIso={ingestMeta.lastUsedAt?.toISOString() ?? null}
          ingestBaseUrl={ingestBaseUrl}
        />
      </section>

      {connected.length === 0 ? (
        <EmptyConnections />
      ) : (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 border-b border-border pb-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">Connected providers</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Connections are (provider, key label) · each key keeps its own
                project tags
              </p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {connected.length} connected key
              {connected.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="flex flex-col gap-4">
            {CATALOG.map((provider) => {
              const keys = bySlug(provider.slug);
              if (keys.length === 0) return null;
              return (
                <ProviderCard
                  key={provider.slug}
                  title={provider.title}
                  slug={provider.slug}
                  hint={provider.hint}
                  keys={keys}
                />
              );
            })}
          </div>
          <p className="border-t border-border pt-4 text-sm text-muted-foreground">
            Sync all keys on cron · connecting a new label never deletes
            siblings.
          </p>
        </section>
      )}
    </div>
  );
}

function EmptyConnections() {
  return (
    <section className="flex flex-col gap-4">
      <div className="rounded-lg border border-border bg-card p-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <h2 className="text-lg font-semibold">No providers connected</h2>
          <p className="max-w-lg text-sm leading-6 text-muted-foreground">
            Add a provider key. You can attach multiple keys per provider with
            different labels (e.g. jobsync vs stylens).
          </p>
          <Link
            href="/connections/add"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" />
            Add provider
          </Link>
        </div>
      </div>
      <div className="flex flex-col border-y border-border text-sm">
        {[
          ["OpenRouter", "Usage + prepaid credits"],
          ["OpenAI", "Admin key · org costs sync"],
          ["Anthropic", "Admin key · cost report"],
          ["Gemini", "Key verify only · spend via ingest for now"],
          ["Fal", "Billing events · stylens vision"],
          ["Replicate", "Key verify only · spend via tagged ingest"],
          ["Jina", "Key verify only · embed spend via ingest"],
          ["DeepSeek", "Prepaid USD balance · chat via ingest"],
        ].map(([name, desc]) => (
          <div
            key={name}
            className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-b-0"
          >
            <span className="font-medium">{name}</span>
            <span className="text-muted-foreground">{desc}</span>
          </div>
        ))}
      </div>
      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        v1: OpenRouter, OpenAI, Anthropic, Gemini, Fal, Replicate, Jina, DeepSeek.
      </p>
    </section>
  );
}

function ProviderCard({
  title,
  slug,
  hint,
  keys,
}: {
  title: string;
  slug: string;
  hint: string;
  keys: Conn[];
}) {
  const warn =
    slug === "gemini" || slug === "replicate" || slug === "jina";
  return (
    <Card className="overflow-hidden p-0 shadow-xs">
      <CardHeader className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
        <div className="flex items-center gap-2">
          <span
            className={`size-2 rounded-full ${warn ? "bg-chart-3" : "bg-primary"}`}
          />
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
        <Link
          href={`/connections/add?provider=${slug}`}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-accent sm:w-auto"
        >
          <Plus className="size-4" />
          Add another key
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {keys.map((c, i) => (
          <div
            key={c.providerId}
            className={`px-4 py-5 sm:px-6 ${i < keys.length - 1 ? "border-b border-border" : ""}`}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-mono">
                    {c.keyLabel || c.defaultProject || "primary"}
                  </Badge>
                  {warn ? (
                    <Badge
                      variant="secondary"
                      className="border border-chart-3/30 text-chart-3"
                    >
                      Key verified · no usage API yet
                    </Badge>
                  ) : c.lastSyncMeta?.usedKeyDailyFallback ? (
                    <Badge variant="secondary">daily rollup</Badge>
                  ) : (
                    <Badge>Connected</Badge>
                  )}
                </div>
                <ConnectionMetaLine
                  project={c.defaultProject}
                  balanceLabel={
                    c.balanceUsd != null
                      ? c.balanceSource === "manual"
                        ? `${formatUsd(c.balanceUsd)} estimated`
                        : formatUsd(c.balanceUsd)
                      : "No prepaid balance"
                  }
                  lastSyncAtIso={c.lastSyncAt?.toISOString() ?? null}
                  trailing={
                    c.lastSyncMeta?.isManagementKey
                      ? "Management key"
                      : warn
                        ? "verification only"
                        : null
                  }
                />
                {c.balanceSource === "manual" && c.spendSinceSeedUsd > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Manual seed {formatUsd(c.balanceSeedUsd)} −{" "}
                    {formatUsd(c.spendSinceSeedUsd)} spend since seed
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">{hint}</p>
                {c.lastSyncError ? (
                  <p className="text-sm text-destructive">{c.lastSyncError}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <SyncKeyButton
                    slug={slug}
                    providerId={c.providerId}
                    label={warn ? "Verify key" : "Sync"}
                    variant={warn ? "outline" : "default"}
                  />
                  <ReplaceKeyButton
                    slug={slug}
                    keyLabel={c.keyLabel || c.defaultProject || "primary"}
                    placeholder={PLACEHOLDERS[slug] ?? "API key"}
                  />
                  <DisconnectPlaceholder />
                </div>
                {c.balanceSource !== "api" ? (
                  <ManualBalanceControls providerId={c.providerId} />
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
