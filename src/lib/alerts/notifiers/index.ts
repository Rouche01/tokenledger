import type { AlertChannel } from "@/db/schema";

import type { Notifier } from "../types";
import { discordNotifier, webhookNotifier } from "./webhook";
import { telegramNotifier } from "./telegram";

const registry: Partial<Record<AlertChannel, Notifier>> = {
  telegram: telegramNotifier,
  webhook: webhookNotifier,
  discord: discordNotifier,
};

export function getNotifier(channel: AlertChannel): Notifier {
  const n = registry[channel];
  if (!n) {
    throw new Error(
      `Notifier for channel "${channel}" is not implemented yet`,
    );
  }
  return n;
}

export { telegramNotifier, webhookNotifier, discordNotifier };
