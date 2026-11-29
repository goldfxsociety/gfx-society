/**
 * Idempotent Sub-IB read-only overwrites on VIP channels and the VIP category.
 * Dry-run by default. Pass --apply to PUT only the Sub-IB overwrite (other overwrites are untouched).
 * Do not use setup-server --apply for this. Never prints the token.
 *
 *   DISCORD_BOT_TOKEN=... npm run apply-subib-vip-access
 *   DISCORD_BOT_TOKEN=... npm run apply-subib-vip-access -- --apply
 */
import { bits, Perm } from "../src/discord";
import { READ, VIEW } from "../src/perms";

const snowflake = /^[0-9]{17,20}$/;
const token = process.env.DISCORD_BOT_TOKEN;
const apply = process.argv.includes("--apply");

const SUB_IB_ROLE_ID = process.env.SUB_IB_ROLE_ID ?? "1573961866680729720";
const VIP_VOICE_ALLOW = bits(Perm.VIEW_CHANNEL, Perm.CONNECT, Perm.READ_MESSAGE_HISTORY);
const VIP_VOICE_DENY = bits(Perm.SPEAK, Perm.STREAM, Perm.SEND_MESSAGES);

const TARGETS: Array<{ name: string; id: string; allow: string; deny: string }> = [
  { name: "#ai-signals", id: process.env.AI_SIGNALS_CHANNEL_ID ?? "1573963866952572998", allow: READ, deny: "0" },
  { name: "🔴 pro-indicator-live", id: process.env.PRO_INDICATOR_LIVE_CHANNEL_ID ?? "1573970781744922698", allow: VIP_VOICE_ALLOW, deny: VIP_VOICE_DENY },
  { name: "#pro-indicator-guide", id: process.env.PRO_INDICATOR_GUIDE_CHANNEL_ID ?? "1574780808038715472", allow: READ, deny: "0" },
  { name: "VIP category", id: process.env.VIP_CATEGORY_ID ?? "1573961874402447432", allow: VIEW, deny: "0" },
];

if (!token) {
  console.error("Set DISCORD_BOT_TOKEN in your shell env first.");
  process.exit(1);
}
if (![SUB_IB_ROLE_ID, ...TARGETS.map((t) => t.id)].every((id) => snowflake.test(id))) {
  console.error("A target id is not a snowflake.");
  process.exit(1);
}

const headers = { Authorization: `Bot ${token}`, "Content-Type": "application/json", "User-Agent": "UniverseBot/1.0" };

type Overwrite = { id: string; type: number; allow: string; deny: string };

async function getChannel(id: string) {
  const res = await fetch(`https://discord.com/api/v10/channels/${id}`, { headers });
  if (!res.ok) throw new Error(`GET ${id} HTTP ${res.status}`);
  return (await res.json()) as { id: string; name?: string; permission_overwrites?: Overwrite[] };
}

function same(a: Overwrite | undefined, allow: string, deny: string) {
  return a?.type === 0 && a.allow === allow && a.deny === deny;
}

let changes = 0;
for (const t of TARGETS) {
  const ch = await getChannel(t.id);
  const current = (ch.permission_overwrites ?? []).find((o) => o.id === SUB_IB_ROLE_ID && o.type === 0);
  const ok = same(current, t.allow, t.deny);
  const label = `${t.name} (${t.id})`;
  if (ok) {
    console.log(`OK  ${label}: Sub-IB allow=${t.allow} deny=${t.deny}`);
    continue;
  }
  changes += 1;
  console.log(
    `${apply ? "PUT" : "WOULD"} ${label}: ${current ? `allow=${current.allow} deny=${current.deny}` : "missing"} → allow=${t.allow} deny=${t.deny}`,
  );
  if (!apply) continue;
  const res = await fetch(`https://discord.com/api/v10/channels/${t.id}/permissions/${SUB_IB_ROLE_ID}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ type: 0, allow: t.allow, deny: t.deny }),
  });
  if (!res.ok) {
    console.error(`Failed ${label}: HTTP ${res.status}`);
    process.exit(1);
  }
}

if (!apply) {
  console.log(changes === 0 ? "Dry-run: already in sync." : `Dry-run: ${changes} overwrite(s) would change. Re-run with --apply.`);
} else {
  console.log(changes === 0 ? "Already in sync." : `Applied ${changes} overwrite(s).`);
}
