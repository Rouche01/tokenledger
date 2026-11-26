import { decryptSecret } from "@/lib/crypto";

import type { Notifier, NotifierRule, AlertPayload } from "../types";

function resolveBotToken(rule: NotifierRule): string {
  const encrypted = rule.configJson.botTokenEncrypted;
  if (typeof encrypted === "string" && encrypted.startsWith("tl1:")) {
    return decryptSecret(encrypted);
  }
  const plain = rule.configJson.botToken;
  if (typeof plain === "string" && plain.length > 10) {
    return plain;
  }
  const env = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (env) return env;
  throw new Error(
    "Telegram bot token missing — set configJson.botTokenEncrypted or TELEGRAM_BOT_TOKEN",
  );
}

export const telegramNotifier: Notifier = {
  channel: "telegram",
  async send(payload: AlertPayload, rule: NotifierRule) {
    const token = resolveBotToken(rule);
    const chatId = rule.target;
    if (!chatId) throw new Error("Telegram chat id (target) is required");

    const text = `*${escapeMd(payload.title)}*\n\n${escapeMd(payload.body)}`;
    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "MarkdownV2",
        disable_web_page_preview: true,
      }),
      cache: "no-store",
    });
    const body = (await res.json()) as {
      ok?: boolean;
      description?: string;
    };
    if (!res.ok || !body.ok) {
      // Retry without Markdown if parse fails
      const plain = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: `${payload.title}\n\n${payload.body}`,
          disable_web_page_preview: true,
        }),
        cache: "no-store",
      });
      const plainBody = (await plain.json()) as {
        ok?: boolean;
        description?: string;
      };
      if (!plain.ok || !plainBody.ok) {
        throw new Error(
          plainBody.description ??
            body.description ??
            `Telegram sendMessage failed (${res.status})`,
        );
      }
    }
  },
};

function escapeMd(s: string): string {
  return s.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}
