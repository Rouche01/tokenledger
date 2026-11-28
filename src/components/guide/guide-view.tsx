import Link from "next/link";
import type { ReactNode } from "react";

import { GuideToc } from "./guide-toc";

const PROVIDERS = [
  {
    name: "OpenRouter",
    where: "Create a key in your OpenRouter dashboard.",
    syncs:
      "Usage and credits; a management key also unlocks per-model /activity detail.",
    gotcha: "A normal key still syncs usage and credits.",
  },
  {
    name: "OpenAI",
    where:
      "Create an Organization Admin key (sk-admin…) in your OpenAI organization.",
    syncs: "Organization cost data.",
    gotcha: "Project keys are not enough for cost sync.",
  },
  {
    name: "Anthropic",
    where:
      "Create an Admin key (sk-ant-admin…) in a Console organization that supports the Admin API.",
    syncs: "Usage/cost reports; no public remaining-balance API.",
    gotcha: "Individual accounts often cannot create Admin keys.",
  },
  {
    name: "Fal",
    where: (
      <>
        Create a key at{" "}
        <a
          href="https://fal.ai/dashboard/keys"
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          fal.ai/dashboard/keys
        </a>{" "}
        and choose the BILLING preset (billing:usage:read).
      </>
    ),
    syncs: "Billing usage and prepaid wallet.",
    gotcha: "The API preset alone will not sync usage.",
  },
  {
    name: "Gemini",
    where: "Create a key in Google AI Studio.",
    syncs:
      "Key verification only for now; spend can arrive through tagged ingest.",
    gotcha: "No usage API sync yet.",
  },
] as const;

function Callout({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 rounded-md border border-border bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
      {children}
    </p>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-foreground">{label}</p>
      <p className="mt-1 text-sm leading-5 text-muted-foreground">{children}</p>
    </div>
  );
}

export function GuideView() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pt-8 pb-12">
      <div className="mb-6 md:mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Guide</h1>
        <p className="mt-2 text-muted-foreground">
          How to connect providers, sync spend, and read your ledger.
        </p>
      </div>

      <div className="mb-6 md:hidden">
        <GuideToc variant="chips" />
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-12">
        <div className="hidden md:block">
          <GuideToc variant="sidebar" />
        </div>

        <article className="min-w-0">
          <section id="get-started" className="scroll-mt-24 border-b border-border pb-6">
            <h2 className="text-xl font-semibold tracking-tight">Get started</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Run Tokenledger locally and open the app. API keys stay encrypted
              on this machine and are never shown again in cleartext.
            </p>
            <ol className="mt-4 list-decimal pl-5 text-sm leading-6">
              <li className="mb-2">
                Open{" "}
                <Link href="/connections" className="text-primary hover:underline">
                  Connections
                </Link>
                .
              </li>
              <li>
                Choose{" "}
                <Link
                  href="/connections/add"
                  className="text-primary hover:underline"
                >
                  Add provider
                </Link>{" "}
                and connect a key.
              </li>
            </ol>
            <Callout>
              Keys are encrypted with TOKENLEDGER_MASTER_KEY and stored locally.
            </Callout>
          </section>

          <section
            id="connect-providers"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Connect providers
            </h2>
            <div className="mt-4">
              {PROVIDERS.map((p) => (
                <div
                  key={p.name}
                  className="grid grid-cols-1 gap-3 border-t border-border py-4 sm:grid-cols-4 sm:gap-4"
                >
                  <h3 className="text-sm font-semibold">{p.name}</h3>
                  <Field label="Where to get the key">{p.where}</Field>
                  <Field label="What Tokenledger syncs">{p.syncs}</Field>
                  <Field label="Common gotcha">{p.gotcha}</Field>
                </div>
              ))}
              <div className="border-t border-border" />
            </div>
          </section>

          <section
            id="sync-ingest"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Sync & ingest
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Sync pulls provider billing and usage into SQLite while source
              rows stay granular.
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Use tagged ingest for app traffic (for example, stylens) when
              provider sync cannot attribute it.
            </p>
            <Callout>
              Each connection is a (provider, key label) pair. Keep jobsync and
              stylens as separate OpenRouter keys; adding a label never replaces
              a sibling key.
            </Callout>
          </section>

          <section
            id="prepaid-balances"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Prepaid balances
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              OpenRouter and Fal show wallet balances from sync.
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              For Anthropic and OpenAI, use Set balance or Record top-up on
              Connections; Tokenledger tracks the seed balance minus spend.
            </p>
            <Callout>
              Buy credits in the provider Console, then record the top-up here.
              Tokenledger cannot purchase credits for you.
            </Callout>
          </section>

          <section
            id="reading-overview"
            className="scroll-mt-24 border-b border-border py-6"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              Reading Overview
            </h2>
            <ul className="mt-3 text-sm leading-6 text-muted-foreground">
              <li className="mb-2">
                Month navigator moves between UTC months.
              </li>
              <li className="mb-2">
                Prepaid wallets is the sum of known provider balances.
              </li>
              <li className="mb-2">
                Explore shows the top five in each column; open more for the
                full list.
              </li>
              <li>
                Recent activity switches between Model, Model + day, and Raw;
                Load more appends rows. Usage days are provider UTC days; Today
                and Yesterday labels use local time.
              </li>
            </ul>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Keep aggregated view as primary; raw rows remain available for
              detail.
            </p>
          </section>

          <section id="alerts" className="scroll-mt-24 border-b border-border py-6">
            <h2 className="text-xl font-semibold tracking-tight">Alerts</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Create budgets and low-balance rules; Telegram delivery is
              optional.
            </p>
            <p className="mt-3 text-sm leading-6">
              Configure alerts under{" "}
              <Link href="/budgets" className="text-primary hover:underline">
                Budgets
              </Link>
              .
            </p>
          </section>

          <div className="flex flex-wrap items-center gap-6 pt-6">
            <Link
              href="/connections/add"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Add provider
            </Link>
            <Link
              href="/"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Back to Overview
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
