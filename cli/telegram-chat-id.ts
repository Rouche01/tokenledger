/**
 * Print chat ids seen by your bot (from getUpdates).
 *
 *   npm run alerts:telegram-chat-id
 *
 * Prerequisites:
 * 1. TELEGRAM_BOT_TOKEN in .env
 * 2. Open the bot in Telegram and send it any message first
 */
async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    console.error("Set TELEGRAM_BOT_TOKEN in .env first.");
    process.exitCode = 1;
    return;
  }

  const res = await fetch(
    `https://api.telegram.org/bot${token}/getUpdates?limit=20`,
    { cache: "no-store" },
  );
  const body = (await res.json()) as {
    ok?: boolean;
    description?: string;
    result?: Array<{
      message?: { chat?: { id?: number; type?: string; username?: string; first_name?: string } };
      my_chat_member?: { chat?: { id?: number; type?: string; title?: string } };
      channel_post?: { chat?: { id?: number; type?: string; title?: string } };
    }>;
  };

  if (!body.ok) {
    console.error(
      `getUpdates failed: ${body.description ?? res.status}\nCheck TELEGRAM_BOT_TOKEN.`,
    );
    process.exitCode = 1;
    return;
  }

  const seen = new Map<string, { id: number; type?: string; label?: string }>();
  for (const update of body.result ?? []) {
    const chat =
      update.message?.chat ??
      update.my_chat_member?.chat ??
      update.channel_post?.chat;
    if (!chat?.id) continue;
    const key = String(chat.id);
    if (seen.has(key)) continue;
    seen.set(key, {
      id: chat.id,
      type: chat.type,
      label:
        "title" in chat && typeof chat.title === "string"
          ? chat.title
          : "username" in chat && typeof chat.username === "string"
            ? `@${chat.username}`
            : "first_name" in chat && typeof chat.first_name === "string"
              ? chat.first_name
              : undefined,
    });
  }

  if (seen.size === 0) {
    console.log(
      [
        "No chats found yet.",
        "",
        "Do this, then re-run:",
        "  1. In Telegram, search for your bot by username",
        "  2. Tap Start (or send any message like \"hi\")",
        "  3. npm run alerts:telegram-chat-id",
        "",
        "Note: the field is chat.id (not chatId).",
        "If you previously set a webhook on this bot, getUpdates stays empty — delete it:",
        `  curl -s \"https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/deleteWebhook\"`,
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  }

  console.log("Chat id(s) your bot can see:\n");
  for (const c of seen.values()) {
    console.log(
      `  ${c.id}  (${c.type ?? "unknown"}${c.label ? ` · ${c.label}` : ""})`,
    );
  }
  console.log(
    [
      "",
      "Use the private chat id with:",
      `  TELEGRAM_CHAT_ID=${[...seen.values()][0]?.id} npm run alerts:test-telegram`,
      "or put TELEGRAM_CHAT_ID=… in .env",
    ].join("\n"),
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
