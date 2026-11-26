import type { AlertPayload, Notifier, NotifierRule } from "../types";

/** Generic JSON webhook — also usable for Discord incoming webhooks. */
export const webhookNotifier: Notifier = {
  channel: "webhook",
  async send(payload: AlertPayload, rule: NotifierRule) {
    const url = rule.target;
    if (!url?.startsWith("http")) {
      throw new Error("Webhook target must be an http(s) URL");
    }
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: payload.kind,
        title: payload.title,
        body: payload.body,
        fingerprint: payload.fingerprint,
        meta: payload.meta ?? {},
        // Discord-friendly fallback content
        content: `**${payload.title}**\n${payload.body}`,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `Webhook POST failed (${res.status})${text ? `: ${text.slice(0, 200)}` : ""}`,
      );
    }
  },
};

/** Thin alias — Discord Incoming Webhooks accept the same JSON + content field. */
export const discordNotifier: Notifier = {
  channel: "discord",
  send(payload, rule) {
    return webhookNotifier.send(payload, rule);
  },
};
