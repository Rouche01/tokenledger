"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, RefreshCw, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Props = {
  organizationName: string;
  canManage: boolean;
  initialConfigured: boolean;
  initialPrefix: string | null;
  initialRotatedAtIso: string | null;
  initialLastUsedAtIso: string | null;
  ingestBaseUrl: string;
};

function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function IngestSecretCard({
  organizationName,
  canManage,
  initialConfigured,
  initialPrefix,
  initialRotatedAtIso,
  initialLastUsedAtIso,
  ingestBaseUrl,
}: Props) {
  const [configured, setConfigured] = useState(initialConfigured);
  const [prefix, setPrefix] = useState(initialPrefix);
  const [rotatedAtIso, setRotatedAtIso] = useState(initialRotatedAtIso);
  const [lastUsedAtIso, setLastUsedAtIso] = useState(initialLastUsedAtIso);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"secret" | "env" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerateOrRotate() {
    if (
      configured &&
      !window.confirm(
        "Rotate this organization's ingest secret? Existing apps using the previous secret will receive 401 until updated.",
      )
    ) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/ingest-secret", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Failed (${res.status})`);
        return;
      }
      setConfigured(true);
      setPrefix(data.prefix ?? null);
      setRotatedAtIso(data.rotatedAt ?? null);
      setLastUsedAtIso(null);
      setRevealedSecret(data.secret ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    if (
      !window.confirm(
        "Revoke this organization's ingest secret? External apps posting to /api/ingest will receive 401 until a new secret is generated.",
      )
    ) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/ingest-secret", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Failed (${res.status})`);
        return;
      }
      setConfigured(false);
      setPrefix(null);
      setRotatedAtIso(null);
      setLastUsedAtIso(null);
      setRevealedSecret(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function copyText(text: string, field: "secret" | "env") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  }

  const rotatedLabel = formatDateTime(rotatedAtIso);
  const lastUsedLabel = formatDateTime(lastUsedAtIso);
  const envSnippet = revealedSecret
    ? `TOKENLEDGER_URL=${ingestBaseUrl}\nTOKENLEDGER_INGEST_SECRET=${revealedSecret}`
    : null;

  return (
    <Card className="overflow-hidden p-0 shadow-xs">
      <CardHeader className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-primary" />
          <CardTitle className="text-base">
            Org ingest secret · {organizationName}
          </CardTitle>
          {configured ? (
            <Badge>Active</Badge>
          ) : (
            <Badge variant="secondary">Not generated</Badge>
          )}
        </div>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={configured ? "outline" : "default"}
              onClick={handleGenerateOrRotate}
              disabled={busy}
            >
              <RefreshCw className={`size-3.5 ${busy ? "animate-spin" : ""}`} />
              {configured ? "Rotate secret" : "Generate secret"}
            </Button>
            {configured ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRevoke}
                disabled={busy}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
                Revoke
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-4 px-4 py-5 sm:px-6">
        <p className="text-sm text-muted-foreground">
          External apps send this bearer token to{" "}
          <span className="font-mono text-xs text-foreground">
            POST /api/ingest
          </span>{" "}
          and{" "}
          <span className="font-mono text-xs text-foreground">
            POST /api/ingest/from-response
          </span>
          . Only its SHA-256 hash is stored; events automatically route to{" "}
          <span className="font-medium text-foreground">{organizationName}</span>.
        </p>

        {configured ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <div>
              Prefix:{" "}
              <span className="font-mono text-foreground">{prefix}…</span>
            </div>
            {rotatedLabel ? <div>Rotated: {rotatedLabel}</div> : null}
            <div>Last used: {lastUsedLabel ?? "Never"}</div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No per-org ingest secret yet. Generate one to lock HTTP ingest to
            this organization (required whenever multiple organizations exist).
          </p>
        )}

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Only organization owners or admins can generate, rotate, or revoke
            ingest secrets.
          </p>
        ) : null}

        {revealedSecret && envSnippet ? (
          <div className="flex flex-col gap-3 rounded-md border border-primary/30 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-foreground">
                Copy this secret now — it will not be shown again after leaving
                this page.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyText(revealedSecret, "secret")}
                >
                  {copiedField === "secret" ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  {copiedField === "secret" ? "Copied secret" : "Copy secret"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyText(envSnippet, "env")}
                >
                  {copiedField === "env" ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  {copiedField === "env" ? "Copied .env" : "Copy .env snippet"}
                </Button>
              </div>
            </div>
            <pre className="overflow-x-auto rounded border border-border bg-background p-3 font-mono text-xs text-foreground">
              {envSnippet}
            </pre>
          </div>
        ) : null}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
