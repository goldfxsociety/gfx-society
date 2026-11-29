import { Expander } from "@/components/layout/expander";
import { OpenOnHash } from "@/components/layout/open-on-hash";
import { ACCM_COPY, ACCM_COPY_EN, ACCM_DISCORD_ID } from "@/content/accm-guide";
import { LANDING_COPY, LANDING_COPY_EN } from "@/content/landing";

/** Closed prep for the lesson help deep link (/#discord). Not a funnel CTA. */
export function DiscordPrep({ lang }: { lang: "tl" | "en" }) {
  const copy = lang === "en" ? ACCM_COPY_EN : ACCM_COPY;
  const summary = lang === "en" ? LANDING_COPY_EN.discordSummary : LANDING_COPY.discordSummary;
  return (
    <>
      <Expander summary={summary} testId="discord-prep" id={ACCM_DISCORD_ID}>
        <p>
          <span className="font-medium text-foreground">{copy.discordLabel}:</span> {copy.discordPrep}
        </p>
      </Expander>
      <OpenOnHash id={ACCM_DISCORD_ID} />
    </>
  );
}
