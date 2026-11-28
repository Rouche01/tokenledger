import type { IngestEventInput } from "@/lib/ingest/ingest";

/**
 * Call-site metadata the app always knows; never inferred from provider JSON.
 * Normalizers only extract usage/cost/model/id from the response.
 */
export type CallSiteMeta = {
  project: string;
  keyLabel?: string;
  agent?: string;
  feature?: string;
  team?: string;
  customer?: string;
  /** Defaults to "middleware". Use "smoke" for fixtures (hidden from dashboards). */
  source?: string;
  /** Override provider slug when the response does not imply it. */
  provider?: string;
  occurredAt?: string | Date;
};

export type NormalizedIngest = IngestEventInput;
