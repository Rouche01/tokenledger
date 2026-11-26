/**
 * Send a one-shot Telegram test message through the Notifier adapter.
 *
 * Prefers an existing telegram alert_rule in SQLite. Otherwise uses env:
 *
 *   TELEGRAM_BOT_TOKEN=… TELEGRAM_CHAT_ID=… npm run alerts:test-telegram
 *
 * Optional flags:
 *   --chat-id=123456789
 *   --message="custom text"
 */
import { eq } from "drizzle-orm";

import { db } from "../src/db";
import { alertRules } from "../src/db/schema";
import { telegramNotifier } from "../src/lib/alerts/notifiers/telegram";

function argValue(name: string): string | undefined {
  const prefix = `${name}=`;
  const hit = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

async function main() {
  const customMessage = argValue("--message");
  const chatOverride =
    argValue("--chat-id") ?? process.env.TELEGRAM_CHAT_ID?.trim();

  const rule = db
    .select()
    .from(alertRules)
    .where(eq(alertRules.channel, "telegram"))
    .all()
    .find((r) => r.enabled);

  const target = chatOverride || rule?.target;
  if (!target) {
    console.error(
      [
        "No Telegram chat id.",
        "Create a telegram alert rule in the dashboard, or set:",
        "  TELEGRAM_CHAT_ID=… npm run alerts:test-telegram",
        "  npm run alerts:test-telegram -- --chat-id=123456789",
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  }

  const configJson = { ...(rule?.configJson ?? {}) };
  if (!configJson.botTokenEncrypted && !configJson.botToken) {
    // telegramNotifier will fall back to TELEGRAM_BOT_TOKEN
  }

  if (
    !configJson.botTokenEncrypted &&
    !configJson.botToken &&
    !process.env.TELEGRAM_BOT_TOKEN?.trim()
  ) {
    console.error(
      [
        "No Telegram bot token.",
        "Save one on an alert rule, or set TELEGRAM_BOT_TOKEN in .env.",
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  }

  const when = new Date().toISOString();
  await telegramNotifier.send(
    {
      kind: "spike",
      title: "Tokenledger test",
      body:
        customMessage ??
        `Telegram notifier OK at ${when}.\nThis is a manual CLI test — not a real spend alert.`,
      fingerprint: `test:telegram:${when}`,
      meta: { source: "cli/test-telegram" },
    },
    {
      target,
      configJson,
    },
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        channel: "telegram",
        chatId: target,
        usedRuleId: rule?.id ?? null,
        usedEnvToken: !configJson.botTokenEncrypted && !configJson.botToken,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
