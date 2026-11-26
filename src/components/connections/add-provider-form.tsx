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
  CardFooter,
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
  },
  {
    slug: "openai",
    title: "OpenAI",
    blurb: "Admin key · org costs sync",
    formTitle: "Connect OpenAI",
    placeholder: "sk-admin-…",
    tip: "Admin access is required for org-level cost sync.",
  },
  {
    slug: "anthropic",
    title: "Anthropic",
    blurb: "Admin key · cost report",
    formTitle: "Connect Anthropic",
    placeholder: "sk-ant-admin01-…",
    tip: "Admin API access is required for cost_report.",
  },
  {
    slug: "gemini",
    title: "Gemini",
    blurb: "Key verify only · spend via ingest for now",
    formTitle: "Verify Gemini",
    placeholder: "AIza…",
    tip: "Key verification is available now; spend arrives through ingest / billing later.",
  },
  {
    slug: "fal",
    title: "Fal",
    blurb: "Billing events · stylens vision features",
    formTitle: "Connect Fal",
    placeholder: "Key … or raw key",
    tip: "Use a key with BILLING or READONLY preset (billing:usage:read). Endpoint IDs map to stylens features when known.",
  },
] as const;

const COMING = ["Replicate", "DeepSeek", "Jina"] as const;

export function AddProviderForm({
  initialProvider = "openrouter",
}: {
  initialProvider?: string;
}) {
  const router = useRouter();
  const startSlug = PROVIDERS.some((p) => p.slug === initialProvider)
    ? initialProvider
    : "openrouter";
  const [provider, setProvider] = useState(startSlug);
  const [apiKey, setApiKey] = useState("");
  const [keyLabel, setKeyLabel] = useState("jobsync");
  const [project, setProject] = useState("jobsync");
  const [saved, setSaved] = useState(false);
  const [synced, setSynced] = useState(false);
  const [pending, startTransition] = useTransition();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meta = useMemo(
    () => PROVIDERS.find((p) => p.slug === provider) ?? PROVIDERS[0],
    [provider],
  );

  async function onSave() {
    setError(null);
    try {
      const label = keyLabel.trim() || "jobsync";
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
    <main className="min-h-screen bg-muted/40 px-6 py-12">
      <Card className="mx-auto max-w-3xl shadow-sm">
        <CardHeader className="gap-4">
          <Link
            href="/connections"
            className="flex h-9 w-fit flex-row items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="size-4 shrink-0" />
            Connections
          </Link>
          <div className="flex items-center gap-2">
            <CardTitle className="text-2xl">Add provider</CardTitle>
            <Badge variant="outline">Local-first</Badge>
          </div>
          <CardDescription>
            Save an encrypted key locally, then run Sync to pull usage.
          </CardDescription>
          <div className="flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
            <LockKeyhole className="size-4 shrink-0" />
            <span>
              Keys are encrypted with TOKENLEDGER_MASTER_KEY and never shown
              again in cleartext.
            </span>
          </div>
        </CardHeader>
        <div className="border-t border-border" />
        <CardContent className="pt-6">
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
                {keyLabel.trim() || "jobsync"}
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
            <div className="grid gap-8 md:grid-cols-2">
              <section className="flex flex-col gap-4">
                <div>
                  <h2 className="text-base font-semibold">Choose a provider</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Available connections
                  </p>
                </div>
                <div className="flex w-full flex-col items-stretch gap-2">
                  {PROVIDERS.map((p) => {
                    const active = provider === p.slug;
                    return (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => setProvider(p.slug)}
                        className={`h-auto justify-start rounded-md border px-4 py-3 text-left ${
                          active
                            ? "border-primary/40 bg-primary/10"
                            : "border-border bg-background hover:bg-accent"
                        }`}
                      >
                        <span className="flex flex-col items-start gap-1">
                          <span className="text-sm font-medium">{p.title}</span>
                          <span className="text-xs text-muted-foreground">
                            {p.blurb}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-col gap-2 pt-2">
                  {COMING.map((name) => (
                    <div
                      key={name}
                      className="flex items-center justify-between rounded-md border border-border/60 bg-muted/40 px-4 py-3 opacity-60"
                    >
                      <span className="text-sm">{name}</span>
                      <span className="text-xs text-muted-foreground">
                        Coming in v1.1
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="flex flex-col gap-6">
                <h2 className="text-base font-semibold">{meta.formTitle}</h2>
                <div className="flex flex-col gap-4">
                  <Field
                    label="Key label"
                    description="Unique per provider · used as (slug, keyLabel). Often matches your default project."
                  >
                    <Input
                      value={keyLabel}
                      onChange={(e) => {
                        setKeyLabel(e.target.value);
                        if (project === keyLabel || project === "jobsync") {
                          setProject(e.target.value || "jobsync");
                        }
                      }}
                      placeholder="jobsync"
                    />
                  </Field>
                  <Field
                    label="API key"
                    description="Stored encrypted locally and never rendered again."
                  >
                    <Input
                      type="password"
                      autoComplete="off"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={meta.placeholder}
                    />
                  </Field>
                  <Field
                    label="Default project tag"
                    description="Defaults to the key label and is applied to synced events as project=…"
                  >
                    <Input
                      value={project}
                      onChange={(e) => setProject(e.target.value)}
                    />
                  </Field>
                </div>
                <div className="flex gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                  <Info className="size-4 shrink-0 text-primary" />
                  <span>{meta.tip}</span>
                </div>
              </section>
            </div>
          )}
          {error ? (
            <p className="mt-4 text-sm text-destructive">{error}</p>
          ) : null}
        </CardContent>
        {!saved ? (
          <CardFooter className="justify-between gap-3 border-t border-border pt-6">
            <Link
              href="/connections"
              className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-accent"
            >
              Cancel
            </Link>
            <Button onClick={onSave} disabled={pending || apiKey.length < 10}>
              <LockKeyhole className="size-4" />
              {pending ? "Saving…" : "Save encrypted key"}
            </Button>
          </CardFooter>
        ) : null}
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
