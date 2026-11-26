"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function ConnectProviderForm({
  slug,
  label,
  placeholder,
  hint,
  mode = "connect",
  defaultProject = "jobsync",
}: {
  slug: string;
  label: string;
  placeholder: string;
  hint?: string;
  mode?: "connect" | "replace";
  defaultProject?: string;
}) {
  const router = useRouter();
  const [apiKey, setApiKey] = useState("");
  const [project, setProject] = useState(defaultProject);
  const [open, setOpen] = useState(mode === "connect");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    try {
      const res = await fetch(`/api/providers/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          apiKey,
          defaultTags: { project, source: "provider_sync" },
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? "Failed to save key");
        return;
      }
      setApiKey("");
      setOk(
        mode === "replace"
          ? "Key replaced — sync again to refresh usage."
          : "Key saved encrypted.",
      );
      if (mode === "replace") setOpen(false);
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (mode === "replace" && !open) {
    return (
      <div className="flex flex-col items-start gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-sm font-medium text-accent-deep underline-offset-2 hover:underline"
        >
          Replace {label} key
        </button>
        {ok ? <p className="text-sm text-accent-deep">{ok}</p> : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-3">
      {hint ? <p className="text-xs text-ink-muted">{hint}</p> : null}
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-muted">
          {mode === "replace" ? `New ${label} key` : `${label} key`}
        </span>
        <input
          type="password"
          autoComplete="off"
          required
          minLength={10}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={placeholder}
          className="rounded-md border border-ink/15 bg-paper px-3 py-2 font-mono text-sm outline-none focus:border-accent"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-muted">Default project tag</span>
        <input
          type="text"
          value={project}
          onChange={(e) => setProject(e.target.value)}
          className="rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="w-fit rounded-md border border-ink/20 bg-paper px-3 py-2 text-sm font-medium text-ink hover:bg-ink/5 disabled:opacity-40"
        >
          {pending
            ? "Saving…"
            : mode === "replace"
              ? "Replace encrypted key"
              : "Save encrypted key"}
        </button>
        {mode === "replace" ? (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setApiKey("");
              setError(null);
            }}
            className="text-sm text-ink-muted hover:text-ink"
          >
            Cancel
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {ok && mode === "connect" ? (
        <p className="text-sm text-accent-deep">{ok}</p>
      ) : null}
    </form>
  );
}
