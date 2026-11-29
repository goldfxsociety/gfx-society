import Link from "next/link";
import { LanguageSwitch } from "@/components/academy/language-switch";
import { AccmLines, MUTED_LINK } from "@/components/funnel/gate-lines";
import { TransferHelp } from "@/app/system/join/transfer-help";
import { RISK_LINE, RISK_LINE_EN_SHORT } from "@/config/training";
import { TRANSFER_PAGE_COPY, TRANSFER_PAGE_COPY_EN } from "@/content/landing";

export function TransferPage({ lang }: { lang: "tl" | "en" }) {
  const en = lang === "en";
  const c = en ? TRANSFER_PAGE_COPY_EN : TRANSFER_PAGE_COPY;
  const back = en ? "/en" : "/";
  const unlock = en ? "/en/system/join?next=/training" : "/system/join?next=/training";
  return (
    <div
      lang={en ? "en" : "fil"}
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-6 pt-6 pb-20"
      data-testid="transfer-page"
    >
      <div className="flex items-center justify-between gap-2">
        <Link href={back} className={MUTED_LINK}>
          {c.back}
        </Link>
        <LanguageSwitch current={lang} enHref="/en/accm/transfer" tlHref="/accm/transfer" location="transfer" />
      </div>
      <h1 className="text-2xl font-bold tracking-tight">{c.h1}</h1>
      <p className="text-sm leading-6 text-muted-foreground">{c.lead}</p>
      <TransferHelp lang={lang} expanded goldMailto mailtoLabel={c.openEmail} copyLabel={c.copyText} />
      <p className="text-sm text-muted-foreground">{c.copyFallback}</p>
      <AccmLines en={en} />
      <Link href={unlock} className={MUTED_LINK}>
        {c.unlock}
      </Link>
      <p className="text-xs text-muted-foreground" data-testid="risk-line">
        {en ? RISK_LINE_EN_SHORT : RISK_LINE}
      </p>
    </div>
  );
}
