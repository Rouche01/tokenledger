import type { UsageTags } from "./schema";

/** Flatten UsageTags into denormalized hot-tag columns for inserts. */
export function hotTagsFrom(tags: UsageTags | null | undefined) {
  const t = tags ?? {};
  return {
    tagSource: t.source ?? null,
    tagProject: t.project ?? null,
    tagAgent: t.agent ?? null,
    tagFeature: t.feature ?? null,
    tagTeam: t.team ?? null,
    tagCustomer: t.customer ?? null,
  };
}

/** Merge default provider tags with event tags (event wins). */
export function mergeTags(
  defaults: UsageTags | null | undefined,
  overrides: UsageTags | null | undefined,
): UsageTags {
  return { ...(defaults ?? {}), ...(overrides ?? {}) };
}
