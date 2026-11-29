import Image from "next/image";
import { LANDING_COPY } from "@/content/landing";

/** Cropped TRXProScalper livestream still (Design final, MT5 title bar and mt4trx.com branding covered). */
export function HeroShot() {
  const c = LANDING_COPY;
  return (
    <figure className="flex flex-col gap-2" data-testid="hero-shot">
      <Image
        src="/landing/trxproscalper-hero.webp"
        alt={c.heroAlt}
        width={1080}
        height={554}
        priority
        className="h-auto w-full rounded-lg"
      />
      <figcaption className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-3 text-xs text-muted-foreground">
          {c.heroCaptionTool}
        </span>
        <span>{c.heroCaptionRest.trim()}</span>
      </figcaption>
    </figure>
  );
}
