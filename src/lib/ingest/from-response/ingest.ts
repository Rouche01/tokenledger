import {
  ingestEvent,
  type IngestEventResult,
} from "@/lib/ingest/ingest";

import {
  DEFAULT_RESPONSE_KIND,
  fromProviderResponse,
  type ResponseAdapter,
  type ResponseKind,
} from "./dispatch";
import type { CallSiteMeta } from "./types";

export type IngestFromResponseInput = {
  organizationId?: string | null;
  adapter: ResponseAdapter;
  response: unknown;
  meta: CallSiteMeta;
  /** Defaults to `chat` (token usage adapters). */
  kind?: ResponseKind;
};

/**
 * Normalize a known provider response, then write via ingestEvent.
 * Prefer this in-process; HTTP apps can POST /api/ingest/from-response instead.
 */
export function ingestFromResponse(
  input: IngestFromResponseInput,
): IngestEventResult {
  const event = fromProviderResponse(
    input.adapter,
    input.response,
    input.meta,
    input.kind ?? DEFAULT_RESPONSE_KIND,
  );
  return ingestEvent({
    ...event,
    organizationId: input.organizationId ?? undefined,
  });
}
