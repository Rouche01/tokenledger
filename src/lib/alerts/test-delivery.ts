import type { AlertChannel, AlertKind } from "@/db/schema";

import { getNotifier } from "./notifiers";
import type { AlertPayload, NotifierRule } from "./types";

export function buildTestAlertPayload(kind: AlertKind = "budget"): AlertPayload {
  const when = new Date().toISOString();
  return {
    kind,
    title: "Tokenledger test",
    body: `Delivery check OK at ${when}.\nThis is a test ping — not a real spend alert.`,
    fingerprint: `test:${when}`,
    meta: { source: "alerts/test", test: true },
  };
}

/** Send a labeled test ping. Does not record a delivery fingerprint. */
export async function sendTestAlert(input: {
  channel: AlertChannel;
  target: string;
  configJson?: Record<string, unknown>;
  kind?: AlertKind;
}): Promise<void> {
  const notifier = getNotifier(input.channel);
  const rule: NotifierRule = {
    target: input.target,
    configJson: input.configJson ?? {},
  };
  await notifier.send(buildTestAlertPayload(input.kind), rule);
}
