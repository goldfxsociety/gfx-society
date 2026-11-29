import { GoldQuiz } from "@/components/landing/gold-quiz";
import { LANDING_COPY, LANDING_COPY_EN } from "@/content/landing";
import { landingSampleSignalEnabled, LANDING_SAMPLE_SIGNAL } from "@/lib/landing/sample-signal";

const TEASER = "/landing/gold-reset-teaser.mp4";
const POSTER = "/landing/gold-reset-teaser-poster.webp";
const CAPTIONS = "/landing/gold-reset-teaser.vtt";

/**
 * Flip to true when public/landing/gold-reset-teaser.mp4 (≤20s, ≤3 MB, intro cut only)
 * and its captions track are in the tree. No course trailer was on the box at build time.
 */
export const LANDING_TEASER_AVAILABLE = false;

export function TikimCards({
  lang,
  registerHref,
  transferHref,
}: {
  lang: "tl" | "en";
  registerHref: string | null;
  transferHref: string;
}) {
  const c = lang === "en" ? LANDING_COPY_EN : LANDING_COPY;
  const signal = landingSampleSignalEnabled() ? LANDING_SAMPLE_SIGNAL : null;
  return (
    <div className="flex flex-col gap-4" data-testid="tikim-cards">
      <article className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4" data-testid="tikim-gold-reset">
        <h2 className="text-base font-semibold">{c.goldResetTitle}</h2>
        <p className="text-sm text-muted-foreground">{c.goldResetBody}</p>
        {LANDING_TEASER_AVAILABLE && (
          <video
            className="h-auto w-full rounded-md"
            controls
            playsInline
            muted
            preload="metadata"
            poster={POSTER}
          >
            <source src={TEASER} type="video/mp4" />
            <track kind="captions" srcLang={lang === "en" ? "en" : "fil"} src={CAPTIONS} default />
          </video>
        )}
      </article>

      {signal && (
        <article className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4" data-testid="tikim-signal">
          <h2 className="text-base font-semibold">
            {lang === "en" ? "Sample signal" : "Halimbawang signal"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {lang === "en"
              ? `Example only — past signal · ${signal.datePostedPht}`
              : `Halimbawa lang — lumang signal · ${signal.datePostedPht}`}
          </p>
          <p className="whitespace-pre-line text-sm">{signal.text}</p>
          <p className="text-xs text-muted-foreground">Signals can be wrong.</p>
        </article>
      )}

      <article className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4" data-testid="tikim-quiz">
        <h2 className="text-base font-semibold">{c.quizTitle}</h2>
        <GoldQuiz lang={lang} registerHref={registerHref} transferHref={transferHref} />
      </article>
    </div>
  );
}
