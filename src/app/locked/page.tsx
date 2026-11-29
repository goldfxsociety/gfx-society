import type { Metadata } from "next";
import Link from "next/link";
import { AccmCtaPair } from "@/components/landing/cta-pair";
import { AccmLines, MUTED_LINK, UuDiscordMutedLink } from "@/components/funnel/gate-lines";
import { accmHref } from "@/config/journey";
import { MERGED_RISK_LINE, MERGED_RISK_LINE_EN } from "@/content/landing";
import { safeNextPath } from "@/lib/auth/safe-next";
import { joinPath } from "@/lib/members/routes";
import { createClient } from "@/lib/supabase/server";
import { LOCKED_COPY } from "@/content/locked";

/**
 * G. Locked state. The proxy rewrites every locked route here for guests, Explorers and pending-request
 * users (URL kept). Same card for all of them. Two-button pair (funnel simplify v3). noindex.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Members only", robots: { index: false, follow: false } };

export default async function LockedPage({ searchParams }: { searchParams: Promise<{ next?: string; lang?: string }> }) {
  const sp = await searchParams;
  const en = sp.lang === "en";
  const c = en ? LOCKED_COPY.en : LOCKED_COPY.tl;
  const next = safeNextPath(sp.next, "/training");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);
  const account = loggedIn
    ? { href: joinPath(next, en ? "/en/system/join" : "/system/join"), label: c.verify }
    : { href: `/login?next=${encodeURIComponent(next)}`, label: c.login };
  const registerHref = accmHref("accm_page") || null;
  const transferHref = en ? "/en/accm/transfer" : "/accm/transfer";
  return (
    <div lang={en ? "en" : "fil"} className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-6 py-10" data-testid="locked-card">
      <h1 className="text-2xl font-bold tracking-tight">{c.h1}</h1>
      <p className="text-sm text-muted-foreground">{c.body}</p>
      <AccmCtaPair lang={en ? "en" : "tl"} registerHref={registerHref} transferHref={transferHref} />
      <AccmLines en={en} />
      <div className="flex flex-col">
        <Link href={account.href} className={MUTED_LINK}>{account.label}</Link>
        <UuDiscordMutedLink page="locked" en={en} />
      </div>
      <p className="text-xs text-muted-foreground" data-testid="risk-line">{en ? MERGED_RISK_LINE_EN : MERGED_RISK_LINE}</p>
    </div>
  );
}
