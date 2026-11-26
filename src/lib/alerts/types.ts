import type { AlertChannel, AlertKind } from "@/db/schema";

export type AlertPayload = {
  kind: AlertKind;
  title: string;
  body: string;
  fingerprint: string;
  meta?: Record<string, unknown>;
};

export type NotifierRule = {
  target: string;
  configJson: Record<string, unknown>;
};

export interface Notifier {
  readonly channel: AlertChannel;
  send(payload: AlertPayload, rule: NotifierRule): Promise<void>;
}

export type AlertRunSummary = {
  checked: number;
  sent: number;
  skipped: number;
  failed: number;
  results: Array<{
    fingerprint: string;
    status: "sent" | "skipped" | "failed";
    error?: string;
  }>;
};
