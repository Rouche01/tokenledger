export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
        Tokenledger
      </p>
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">
        Personal AI spend, one ledger.
      </h1>
      <p className="max-w-prose text-base leading-7 text-zinc-600">
        Track usage across OpenRouter, OpenAI, Anthropic, Gemini, and later Fal
        / Replicate. Tag by project and source. Budget alerts and low-balance
        nudges come next.
      </p>
      <ul className="space-y-2 text-sm text-zinc-600">
        <li>Local-first — SQLite in <code className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-xs">data/</code></li>
        <li>Scaffold ready — schema and OpenRouter sync are next</li>
        <li>
          Run <code className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-xs">npm run dev</code> on localhost
        </li>
      </ul>
    </main>
  );
}
