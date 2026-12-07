"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = {
  token: string;
  email: string;
  organizationName: string;
  existingUser: boolean;
};

export function AcceptInviteForm({
  token,
  email,
  organizationName,
  existingUser,
}: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (!existingUser && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/invite/${encodeURIComponent(token)}/accept`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...(existingUser ? {} : { name: name.trim() || undefined }),
            password,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Could not accept invitation (${res.status}).`);
        setSubmitting(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-foreground">Email</label>
        <Input
          type="email"
          value={email}
          disabled
          readOnly
          className="bg-muted/40"
        />
      </div>

      {!existingUser ? (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="invite-name"
            className="text-xs font-medium text-foreground"
          >
            Display name{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id="invite-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder={email.split("@")[0] || "Your name"}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
          />
        </div>
      ) : (
        <p className="rounded-md border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
          An account already exists for <span className="font-medium text-foreground">{email}</span>.
          Enter your existing password to join{" "}
          <span className="font-medium text-foreground">{organizationName}</span>.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="invite-password"
          className="text-xs font-medium text-foreground"
        >
          {existingUser ? "Your password" : "Create password"}
        </label>
        <Input
          id="invite-password"
          name="password"
          type="password"
          autoComplete={existingUser ? "current-password" : "new-password"}
          required
          minLength={8}
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
        />
      </div>

      {!existingUser ? (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="invite-confirm-password"
            className="text-xs font-medium text-foreground"
          >
            Confirm password
          </label>
          <Input
            id="invite-confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
          />
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={submitting} className="w-full">
        {submitting
          ? "Joining workspace…"
          : `Accept invitation & join ${organizationName}`}
      </Button>
    </form>
  );
}
