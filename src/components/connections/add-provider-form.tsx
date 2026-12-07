"use client";

import {
  Check,
  ChevronLeft,
  Info,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const PROVIDERS = [
  {
    slug: "openrouter",
    title: "OpenRouter",
    blurb: "Usage + prepaid credits · best first connect",
    formTitle: "Connect OpenRouter",
    placeholder: "sk-or-v1-… or management key",
    tip: "Prefer a management key for per-model activity; a normal key still stores daily usage rollups.",
    defaultProject: "jobsync",
  },
  {
    slug: "openai",
    title: "OpenAI",
    blurb: "Admin key · org costs sync",
    formTitle: "Connect OpenAI",
    placeholder: "sk-admin-…",
    tip: "Admin access is required for org-level cost sync.",
    defaultProject: "jobsync",
  },
  {
    slug: "anthropic",
    title: "Anthropic",
    blurb: "Admin key · cost report",
    formTitle: "Connect Anthropic",
    placeholder: "sk-ant-admin01-…",
    tip: "Admin API access is required for cost_report.",
    defaultProject: "stylens",
  },
  {
    slug: "gemini",
    title: "Gemini",
    blurb: "Key verify only · spend via ingest for now",
    formTitle: "Verify Gemini",
    placeholder: "AIza…",
    tip: "Key verification is available now; spend arrives through ingest / billing later.",
    defaultProject: "jobsync",
  },
  {
    slug: "fal",
    title: "Fal",
    blurb: "Billing events · stylens vision features",
    formTitle: "Connect Fal",
    placeholder: "Key … or raw key",
    tip: "Use a key with BILLING or READONLY preset (billing:usage:read). Endpoint IDs map to stylens features when known.",
    defaultProject: "stylens",
  },
  {
    slug: "replicate",
    title: "Replicate",
    blurb: "Key verify only · spend via ingest for now",
    formTitle: "Connect Replicate",
    placeholder: "r8_…",
    tip: "API token from replicate.com/account/api-tokens. Sync verifies the key; there is no public bill API — log predictions with tagged ingest (unitType image|embed).",
    defaultProject: "stylens",
  },
  {
    slug: "jina",
    title: "Jina",
    blurb: "Key verify only · embed spend via ingest",
    formTitle: "Connect Jina",
    placeholder: "jina_…",
    tip: "API key from jina.ai/api-dashboard/key-manager. Sync verifies with a tiny embeddings probe; log production embeds via tagged ingest (unitType=embed).",
    defaultProject: "stylens",
  },
  {
    slug: "deepseek",
    title: "DeepSeek",
    blurb: "Prepaid USD balance · chat via from-response",
    formTitle: "Connect DeepSeek",
    placeholder: "sk-…",
    tip: "API key from platform.deepseek.com. Sync reads GET /user/balance (USD when present). No usage history — log chat with adapter=deepseek (OpenAI-compatible JSON).",
    defaultProject: "jobsync",
  },
] as const;

export function AddProviderForm({
  initialProvider = "openrouter",
}: {
  initialProvider?: string;
}) {
  const router = useRouter();
  const startMeta =
    PROVIDERS.find((p) => p.slug === initialProvider) ?? PROVIDERS[0];
  const [provider, setProvider] = useState(startMeta.slug);
  const [apiKey, setApiKey] = useState("");
  // Free-form inputs — widen past PROVIDERS' literal defaultProject union.
  const [keyLabel, setKeyLabel] = useState<string>(startMeta.defaultProject);
  const [project, setProject] = useState<string>(startMeta.defaultProject);
  const [saved, setSaved] = useState(false);
  const [synced, setSynced] = useState(false);
  const [pending, startTransition] = useTransition();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meta = useMemo(
    () => PROVIDERS.find((p) => p.slug === provider) ?? PROVIDERS[0],
    [provider],
  );

  function selectProvider(slug: (typeof PROVIDERS)[number]["slug"]) {
    const next = PROVIDERS.find((p) => p.slug === slug) ?? PROVIDERS[0];
    const prev = PROVIDERS.find((p) => p.slug === provider) ?? PROVIDERS[0];
    setProvider(slug);
    // Keep custom labels; only rewrite when still on the previous default.
    if (keyLabel === prev.defaultProject) {
      setKeyLabel(next.defaultProject);
    }
    if (project === prev.defaultProject || project === keyLabel) {
      setProject(next.defaultProject);
    }
  }

  async function onSave() {
    setError(null);
    try {
      const label = keyLabel.trim() || meta.defaultProject;
      const res = await fetch(`/api/providers/${provider}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          apiKey,
          keyLabel: label,
          defaultTags: {
            project: project.trim() || label,
            source: "provider_sync",
          },
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Failed to save key");
        return;
      }
      setSaved(true);
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function onSyncNow() {
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch(`/api/sync/${provider}`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "Sync failed");
        return;
      }
      setSynced(true);
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <main className="bg-muted/40 px-6 py-8">
      <Card className="mx-auto max-w-3xl shadow-sm">
        <CardHeader className="gap-3 px-6 pt-5 pb-4">
          <Link
            href="/connections"
            className="flex h-8 w-fit flex-row items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="size-4 shrink-0" />
            Connections
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-2xl">Add provider</CardTitle>
            <Badge variant="outline">Local-first</Badge>
          </div>
          <CardDescription>
            Save an encrypted key locally, then run Sync to pull usage.{" "}
            <Link
              href={`/guide#connect-providers`}
              className="text-primary hover:underline"
            >
              Need a key?
            </Link>
          </CardDescription>
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Keys are encrypted with TOKENLEDGER_MASTER_KEY and never shown
              again in cleartext.
            </span>
          </div>
        </CardHeader>
        <div className="border-t border-border" />
        <CardContent className="px-6 py-5 pb-6">
          {saved ? (
            <div className="flex flex-col items-center justify-center gap-4 rounded-md border border-primary/20 bg-primary/5 px-8 py-12 text-center">
              <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Check className="size-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">
                  {meta.title} connected
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Key saved · run Sync to pull usage
                </p>
              </div>
              <Badge variant="outline" className="font-mono">
                {keyLabel.trim() || meta.defaultProject}
              </Badge>
              <Button onClick={onSyncNow} disabled={syncing || synced}>
                <RefreshCw
                  className={`size-4 ${syncing ? "animate-spin" : ""}`}
                />
                {synced ? "Sync complete" : syncing ? "Syncing…" : "Sync now"}
              </Button>
              <Link
                href="/connections"
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                Back to Connections
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <section className="flex flex-col gap-2">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">
                      Choose a provider
                    </h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {meta.blurb}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PROVIDERS.map((p) => {
                    const active = provider === p.slug;
                    return (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => selectProvider(p.slug)}
                        className={`rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                          active
                            ? "border-primary/40 bg-primary/10 text-foreground"
                            : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                        }`}
                      >
                        {p.title}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="flex flex-col gap-4 border-t border-border pt-5">
                <h2 className="text-base font-semibold">{meta.formTitle}</h2>
                <div className="flex gap-2 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                  <Info className="size-3.5 shrink-0 text-primary" />
                  <span>{meta.tip}</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Key label"
                    description="Unique per provider · used as (slug, keyLabel)."
                  >
                    <Input
                      value={keyLabel}
                      onChange={(e) => {
                        const next = e.target.value;
                        setKeyLabel(next);
                        if (
                          project === keyLabel ||
                          project === meta.defaultProject
                        ) {
                          setProject(next || meta.defaultProject);
                        }
                      }}
                      placeholder={meta.defaultProject}
                    />
                  </Field>
                  <Field
                    label="Default project tag"
                    description="Applied to synced events as project=…"
                  >
                    <Input
                      value={project}
                      onChange={(e) => setProject(e.target.value)}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field
                      label="API key"
                      description="Stored encrypted locally · never shown again."
                    >
                      <Input
                        type="password"
                        autoComplete="off"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder={meta.placeholder}
                      />
                    </Field>
                  </div>
                </div>
                {error ? (
                  <p className="text-sm text-destructive">{error}</p>
                ) : null}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <Link
                    href="/connections"
                    className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-accent"
                  >
                    Cancel
                  </Link>
                  <Button
                    onClick={onSave}
                    disabled={pending || apiKey.length < 10}
                  >
                    <LockKeyhole className="size-4" />
                    {pending ? "Saving…" : "Save encrypted key"}
                  </Button>
                </div>
              </section>
            </div>
          )}
          {saved && error ? (
            <p className="mt-4 text-sm text-destructive">{error}</p>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}

function Field({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      <span className="text-xs text-muted-foreground">{description}</span>
    </label>
  );
}
