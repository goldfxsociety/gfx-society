import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { LanguageSwitch } from "@/components/academy/language-switch";
import { AccmLines, EDU_LINE, EDU_LINE_EN, MUTED_LINK, UuDiscordMutedLink } from "@/components/funnel/gate-lines";
import { Expander } from "@/components/layout/expander";
import { OpenOnHash } from "@/components/layout/open-on-hash";
import { AccmLink } from "@/components/partners/accm-link";
import { buttonVariants } from "@/components/ui/button";
import { accmHref } from "@/config/journey";
import { ACCM_DISCORD_ID, type AccmCopy } from "@/content/accm-guide";
import { TransferHelp } from "@/app/system/join/transfer-help";
import { CodeChip } from "./code-chip";

/** Shared metadata: no ACCM in title/og (spec §0); hreflang pair. */
export function accmMetadata(c: AccmCopy): Metadata {
  return {
    title: c.title,
    description: c.description,
    robots: { index: false, follow: true },
    alternates: { canonical: c.path, languages: { en: "/en/accm", "fil-PH": "/accm", "x-default": "/accm" } },
    openGraph: { title: c.title, description: c.description, url: c.path, images: ["/opengraph-image"], ...(c.lang === "en" ? { locale: "en" } : {}) },
    twitter: { card: "summary_large_image", title: c.title, description: c.description },
  };
}

export type AccmStep = "fork" | "register" | "transfer";
export const accmStep = (v: string | string[] | undefined): AccmStep => (v === "register" || v === "transfer" ? v : "fork");

const gold = cn(buttonVariants({ variant: "default" }), "h-11 w-full");
const outline = cn(buttonVariants({ variant: "outline" }), "h-11 w-full");

/**
 * /accm and /en/accm (accm-first-gate-spec.md v2 §2 B–D): B fork, C ?step=register, D ?step=transfer. Server-rendered,
 * back works, UU #verify can deep-link. One gold per step; no /academy link. "Meron na" goes to Verify first.
 */
export function AccmGuide({ c, step }: { c: AccmCopy; step: AccmStep }) {
  const en = c.lang === "en";
  const lang = en ? "en" : "tl";
  const r = c.register;
  const liveUrl = accmHref("accm_page");
  return (
    <div lang={c.lang} className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-6 pt-6 pb-20" data-step={step}>
      <div className="flex items-center justify-between gap-2">
        {step === "fork" ? <span /> : <Link href={c.path} className={MUTED_LINK}>{r.back}</Link>}
        <LanguageSwitch current={lang} enHref="/en/accm" tlHref="/accm" location="accm" />
      </div>

      {step === "fork" && (
        <section className="flex flex-col gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{c.fork.h1}</h1>
          <p className="text-sm text-muted-foreground">{c.fork.label}</p>
          <Link href={`${c.path}?step=register`} className={gold}>{c.fork.register}</Link>
          <Link href={c.joinHref} className={outline}>{c.fork.have}</Link>
          <AccmLines en={en} />
          <UuDiscordMutedLink page="accm" en={en} />
        </section>
      )}

      {step === "register" && (
        <section className="flex flex-col gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{r.h1}</h1>
          <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm">
            <li>{r.s1}</li>
            <li className="flex flex-wrap items-center gap-2">
              {r.s2} <CodeChip lang={lang} />
            </li>
            <li>{r.s3}</li>
          </ol>
          {liveUrl ? (
            <AccmLink href={liveUrl} className={gold}>{r.cta}</AccmLink>
          ) : (
            <p className="text-sm text-muted-foreground" role="status">{r.unavailable}</p>
          )}
          <AccmLines en={en} />
          <p className="text-xs text-muted-foreground" data-testid="no-deposit">{r.noDeposit}</p>
          <Link href={c.joinHref} className={outline}>{r.done}</Link>
          <Link href={`${c.path}?step=transfer`} className={MUTED_LINK}>{r.transfer}</Link>
        </section>
      )}

      {step === "transfer" && (
        <section className="flex flex-col gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{c.transfer.h1}</h1>
          <TransferHelp lang={lang} expanded goldMailto />
          <p className="text-xs text-muted-foreground">{c.ib}</p>
          <Link href={c.joinHref} className={MUTED_LINK}>{c.transfer.sent}</Link>
        </section>
      )}

      {step === "fork" && (
        <>
          {/* id="discord": the lesson help link (/accm#discord) lands here and opens it. */}
          <Expander summary={c.how} testId="how" id={ACCM_DISCORD_ID}>
            <p>
              <span className="font-medium text-foreground">{c.discordLabel}:</span> {c.discordPrep}
            </p>
            {c.faq.map((f) => (
              <p key={f.q}>
                <span className="font-medium text-foreground">{f.q}</span> {f.a}
                {f.ib ? <span className="text-xs"> {c.ib}</span> : null}
              </p>
            ))}
          </Expander>
          <OpenOnHash id={ACCM_DISCORD_ID} />
        </>
      )}

      <p className="text-xs text-muted-foreground" data-testid="edu-line">
        {step === "register" ? `${r.risk} ` : ""}
        {en ? EDU_LINE_EN : EDU_LINE}
      </p>
    </div>
  );
}
