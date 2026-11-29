import { AccmCtaPair } from "@/components/landing/cta-pair";
import { DiscordPrep } from "@/components/landing/discord-prep";
import { HeroShot } from "@/components/landing/hero-shot";
import { TikimCards } from "@/components/landing/tikim-cards";
import { ValueRows } from "@/components/landing/value-rows";
import { LanguageSwitch } from "@/components/academy/language-switch";
import { AccmLines, MUTED_LINK, UuDiscordMutedLink } from "@/components/funnel/gate-lines";
import { CodeChip } from "@/app/accm/code-chip";
import { accmHref } from "@/config/journey";
import { LANDING_COPY, LANDING_COPY_EN, MERGED_RISK_LINE, MERGED_RISK_LINE_EN } from "@/content/landing";
import Link from "next/link";

export function GuestLanding({ lang }: { lang: "tl" | "en" }) {
  const c = lang === "en" ? LANDING_COPY_EN : LANDING_COPY;
  const registerHref = accmHref("accm_page") || null;
  const transferHref = c.transferPath;
  return (
    <section lang={c.lang} className="flex flex-col gap-5" data-testid="home-hero">
      <div className="order-1 flex flex-col gap-5 md:order-1">
        <LanguageSwitch current={lang} enHref="/en" tlHref="/" location="landing" />
        <span className="text-xs font-semibold uppercase tracking-widest text-primary">{c.eyebrow}</span>
        <h1 className="text-3xl font-bold tracking-tight">{c.h1}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{c.lead}</p>
      </div>
      {/* Mobile (default): CTAs + code above the fold, value rows below them. Desktop (md+): original order. */}
      <div className="order-4 md:order-2">
        <ValueRows rows={c.membersGet} />
      </div>
      <div className="order-5 md:order-3">
        <HeroShot />
      </div>
      <div className="order-2 md:order-4">
        <AccmCtaPair lang={lang} registerHref={registerHref} transferHref={transferHref} />
      </div>
      <div className="order-3 flex flex-col gap-2 md:order-5">
        <AccmLines en={lang === "en"} />
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" data-testid="no-deposit">
          <span>{c.invitation}</span> <CodeChip lang={lang} />
          <span>· {c.noDeposit}</span>
        </p>
        <p className="text-sm font-medium" data-testid="included-line">
          {c.included}
        </p>
      </div>
      <div className="order-6 md:order-6">
        <TikimCards lang={lang} registerHref={registerHref} transferHref={transferHref} />
      </div>
      <div className="order-7 flex flex-col md:order-7">
        <Link href="/login" className={MUTED_LINK}>
          {c.login}
        </Link>
        <UuDiscordMutedLink page="home" en={lang === "en"} />
      </div>
      <div className="order-8 md:order-8">
        <DiscordPrep lang={lang} />
      </div>
      <footer className="order-9 flex flex-col gap-1 md:order-9" data-testid="home-footer">
        <p className="text-xs text-muted-foreground" data-testid="risk-line">
          {lang === "en" ? MERGED_RISK_LINE_EN : MERGED_RISK_LINE}
        </p>
      </footer>
    </section>
  );
}
