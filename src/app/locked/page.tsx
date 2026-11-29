import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { AccmLines, EDU_LINE, EDU_LINE_EN, MUTED_LINK, UuDiscordMutedLink } from "@/components/funnel/gate-lines";
import { safeNextPath } from "@/lib/auth/safe-next";
import { joinPath } from "@/lib/members/routes";
import { createClient } from "@/lib/supabase/server";
import { LOCKED_COPY } from "@/content/locked";

/**
 * G. Locked state (accm-first-gate-spec.md v2 §2 G). The proxy rewrites every locked route here for guests,
 * Explorers and pending-request users (URL kept). Same card for all of them: no lesson titles, no allowlist or
 * request status. Only the login link changes for a signed-in visitor (→ verify). noindex.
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
  return (
    <div lang={en ? "en" : "fil"} className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-6 py-10" data-testid="locked-card">
      <h1 className="text-2xl font-bold tracking-tight">{c.h1}</h1>
      <p className="text-sm text-muted-foreground">{c.body}</p>
      <Link href={en ? "/en/accm" : "/accm"} className={cn(buttonVariants({ variant: "default" }), "h-11 px-5")}>
        {c.gold}
      </Link>
      <AccmLines en={en} />
      <div className="flex flex-col">
        <Link href={account.href} className={MUTED_LINK}>{account.label}</Link>
        <UuDiscordMutedLink page="locked" en={en} />
      </div>
      <p className="text-xs text-muted-foreground">{en ? EDU_LINE_EN : EDU_LINE}</p>
    </div>
  );
}
