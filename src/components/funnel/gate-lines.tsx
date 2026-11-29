import { DiscordApplyLink } from "@/components/funnel/discord-apply-link";
import { IB_DISCLOSURE_TEXT, IB_DISCLOSURE_TEXT_EN, NEUTRAL_LICENSING_TEXT } from "@/config/partners";

/**
 * ACCM-first gate (accm-first-gate-spec.md v2 §0) shared bits. Every ACCM button/link gets the IB line AND the
 * neutral licensing line directly under it. Text comes from src/config/partners.ts (byte-identical).
 */
export function AccmLines({ en = false }: { en?: boolean }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-muted-foreground" data-testid="accm-lines">
      <p>{en ? IB_DISCLOSURE_TEXT_EN : IB_DISCLOSURE_TEXT}</p>
      <p>{NEUTRAL_LICENSING_TEXT}</p>
    </div>
  );
}

/** Once per page (§0). */
export const EDU_LINE = "Education lang, not financial advice.";
export const EDU_LINE_EN = "Education only, not financial advice.";

/** Muted text link style (≥44px tap target, AA contrast via text-muted-foreground + underline). */
export const MUTED_LINK = "inline-flex min-h-11 items-center text-sm text-muted-foreground underline";

/** UU Discord before verification: a muted text link only, never gold, never a card (§0, AC12). */
export function UuDiscordMutedLink({ page, en = false }: { page: "home" | "accm" | "join" | "locked"; en?: boolean }) {
  return (
    <DiscordApplyLink page={page} lang={en ? "en" : "tl"} className={MUTED_LINK} testId="uu-discord-muted">
      Universe Unlimited Discord →
    </DiscordApplyLink>
  );
}
