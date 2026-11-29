/**
 * PATCH the existing pinned #verify panel to the five-button layout.
 * Does not post a second panel. Refuses to run without --confirm-ben-ok. Never prints the token.
 *
 *   DISCORD_BOT_TOKEN=... DISCORD_VERIFY_CHANNEL_ID=1573961880035397722 \
 *   DISCORD_PANEL_MESSAGE_ID=1573965446791561329 \
 *   npm run patch-verify-panel -- --confirm-ben-ok
 */
import { verifyPanel } from "../src/payloads";

const snowflake = /^[0-9]{17,20}$/;
const token = process.env.DISCORD_BOT_TOKEN;
const channelId = process.env.DISCORD_VERIFY_CHANNEL_ID ?? "1573961880035397722";
const messageId = process.env.DISCORD_PANEL_MESSAGE_ID ?? "1573965446791561329";

if (!process.argv.includes("--confirm-ben-ok")) {
  console.error("Public edit: pass --confirm-ben-ok only after Ben approved this panel.");
  process.exit(1);
}
if (!token || !snowflake.test(channelId) || !snowflake.test(messageId)) {
  console.error("Set DISCORD_BOT_TOKEN, and snowflake DISCORD_VERIFY_CHANNEL_ID / DISCORD_PANEL_MESSAGE_ID.");
  process.exit(1);
}

const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages/${messageId}`, {
  method: "PATCH",
  headers: {
    Authorization: `Bot ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "UniverseBot/1.0",
  },
  body: JSON.stringify({ ...verifyPanel(), flags: 0 }),
});
if (!res.ok) {
  console.error(`Failed: HTTP ${res.status}`);
  process.exit(1);
}
const msg = (await res.json()) as { id: string; components?: unknown[] };
const rows = Array.isArray(msg.components) ? msg.components.length : 0;
console.log(`Patched #verify panel ${msg.id} (${rows} component row(s)).`);
