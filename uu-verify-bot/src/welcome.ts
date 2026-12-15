/** #community auto-welcome for newly verified members (UU). Runs AFTER the approval is fully done; it can never change its result. */
import { welcomeMessage } from "./copy";
import { type Deps } from "./deps";
import { DiscordError } from "./discord";

/** Logged without user id, name or message text: status and Discord error code only. */
function logWelcomeFailure(what: string, e: unknown) {
  const detail = e instanceof DiscordError ? `status ${e.status}${e.code !== undefined ? `/${e.code}` : ""}` : "non-discord error";
  console.error(`[uu-bot] welcome ${what}: ${detail}`);
}

/**
 * Post the one welcome in #community. Call only for a first-time Free approval or a new non-client Sub-IB, after the roles,
 * reviewer notice, DM and card cleanup. Never throws. No retry: a failed post stays claimed as "failed".
 */
export async function welcomeNewMember(deps: Deps, userId: string, opts: { isBot: boolean }): Promise<void> {
  try {
    const { cfg, db, discord } = deps;
    if (!cfg.welcomeEnabled || !cfg.communityChannelId || opts.isBot) return;
    if (!(await db.claimWelcome(userId, deps.now().toISOString()))) return;
    let status: "posted" | "failed" = "posted";
    try {
      await discord.createMessage(cfg.communityChannelId, {
        content: welcomeMessage(userId),
        allowed_mentions: { parse: [], users: [userId] },
      });
    } catch (e) {
      status = "failed";
      logWelcomeFailure("post failed", e);
    }
    await db.finishWelcome(userId, status, deps.now().toISOString()).catch((e) => logWelcomeFailure("status update failed", e));
  } catch (e) {
    logWelcomeFailure("skipped", e);
  }
}
