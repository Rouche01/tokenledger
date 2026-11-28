/**
 * Fal request-id matching for ingest ↔ billing sync reconcile.
 *
 * Ingest (stylens middleware): externalId = raw Fal request_id
 * Sync: externalId = fal:{providerId}:billing:{request_id}
 */

const SYNC_BILLING_RE = /^fal:(\d+):billing:(.+)$/;

/** Build sync-row external id (same shape as Fal billing upsert). */
export function falBillingExternalId(
  providerId: number,
  requestId: string,
): string {
  const rid = requestId.trim() || "unknown";
  return `fal:${providerId}:billing:${rid}`;
}

/**
 * Extract Fal request id from a sync billing externalId.
 * `fal:5:billing:01a2195b-…` → `01a2195b-…`
 * Returns null if not a billing sync id.
 */
export function falRequestIdFromSyncExternalId(
  externalId: string | null | undefined,
): string | null {
  const raw = externalId?.trim();
  if (!raw) return null;
  const m = SYNC_BILLING_RE.exec(raw);
  if (!m) return null;
  const requestId = m[2]?.trim();
  if (!requestId || requestId === "unknown") return null;
  return requestId;
}

/**
 * Provider id embedded in a sync billing externalId, if present.
 * `fal:5:billing:…` → `5`
 */
export function falProviderIdFromSyncExternalId(
  externalId: string | null | undefined,
): number | null {
  const raw = externalId?.trim();
  if (!raw) return null;
  const m = SYNC_BILLING_RE.exec(raw);
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isFinite(id) ? id : null;
}

/**
 * Normalize an ingest (or already-raw) externalId to a request id for matching.
 * - Raw request id → trimmed
 * - Sync-shaped id → inner request id
 * - empty / unknown → null
 */
export function falRequestIdFromIngestExternalId(
  externalId: string | null | undefined,
): string | null {
  const raw = externalId?.trim();
  if (!raw || raw === "unknown") return null;
  const fromSync = falRequestIdFromSyncExternalId(raw);
  if (fromSync) return fromSync;
  return raw;
}

/** True when ingest and sync externalIds refer to the same Fal request. */
export function falRequestIdsMatch(
  ingestExternalId: string | null | undefined,
  syncExternalId: string | null | undefined,
): boolean {
  const a = falRequestIdFromIngestExternalId(ingestExternalId);
  const b = falRequestIdFromSyncExternalId(syncExternalId);
  if (!a || !b) return false;
  return a === b;
}
