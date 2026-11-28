"use client";

import { LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SyncKeyButton({
  slug,
  providerId,
  label = "Sync",
  variant = "default",
}: {
  slug: string;
  providerId: number;
  label?: string;
  variant?: "default" | "outline";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function onSync() {
    setError(null);
    try {
      const res = await fetch(`/api/sync/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Sync failed");
        return;
      }
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant={variant}
        onClick={onSync}
        disabled={pending}
        className="h-9"
      >
        {pending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : label === "Sync" ? (
          <RefreshCw className="size-4" />
        ) : null}
        {pending ? "Syncing…" : label}
      </Button>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export function ReplaceKeyButton({
  slug,
  keyLabel,
  placeholder,
}: {
  slug: string;
  keyLabel: string;
  placeholder: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function onSave() {
    setError(null);
    try {
      const res = await fetch(`/api/providers/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          apiKey,
          keyLabel,
          defaultTags: {
            project: keyLabel || "jobsync",
            source: "provider_sync",
          },
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Replace failed");
        return;
      }
      setApiKey("");
      setOpen(false);
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!open) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="h-9"
        onClick={() => setOpen(true)}
      >
        Replace
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-72">
      <Input
        type="password"
        autoComplete="off"
        placeholder={placeholder}
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
      />
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onSave}
          disabled={pending || apiKey.length < 10}
        >
          {pending ? "Saving…" : "Save replacement"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setApiKey("");
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export function DisconnectPlaceholder() {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-9 text-destructive hover:bg-destructive/10 hover:text-destructive"
      disabled
      title="Disconnect API coming next"
    >
      <Trash2 className="size-4" />
      Disconnect
    </Button>
  );
}

/** Set Console reading or record a top-up for seed-minus-spend wallets. */
export function ManualBalanceControls({ providerId }: { providerId: number }) {
  const router = useRouter();
  const [mode, setMode] = useState<"set" | "topup" | null>(null);
  const [amount, setAmount] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    setError(null);
    const value = Number(amount);
    if (!Number.isFinite(value)) {
      setError("Enter a valid number");
      return;
    }
    try {
      const res = await fetch("/api/balances", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          mode === "set"
            ? { mode: "set", providerId, balanceUsd: value }
            : { mode: "topup", providerId, amountUsd: value },
        ),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Save failed");
        return;
      }
      setAmount("");
      setMode(null);
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!mode) {
    return (
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() => setMode("set")}
        >
          Set balance
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() => setMode("topup")}
        >
          Record top-up
        </Button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-72">
      <p className="text-xs text-muted-foreground">
        {mode === "set"
          ? "Paste the Console prepaid balance (USD)."
          : "Amount you just bought in Console (USD)."}
      </p>
      <Input
        type="number"
        inputMode="decimal"
        min={mode === "set" ? 0 : Number.MIN_VALUE}
        step="0.01"
        placeholder={mode === "set" ? "e.g. 50.00" : "e.g. 20.00"}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={onSubmit}
          disabled={pending || amount.trim() === ""}
        >
          {pending ? "Saving…" : mode === "set" ? "Save balance" : "Add top-up"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setMode(null);
            setAmount("");
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
