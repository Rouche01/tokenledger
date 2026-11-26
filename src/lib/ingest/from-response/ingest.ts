import {
  ingestEvent,
  type IngestEventResult,
} from "@/lib/ingest/ingest";

import { fromProviderResponse, type ResponseAdapter } from "./dispatch";
import type { CallSiteMeta } from "./types";

export type IngestFromResponseInput = {
  adapter: ResponseAdapter;
  response: unknown;
  meta: CallSiteMeta;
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
  );
  return ingestEvent(event);
}
