import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { LogoutButton } from "@/components/auth/logout-button";
import { cn } from "cn";
import { RISK_LINE } from "@/config/training";
import { getMembership } from "@/lib/members/membership";
import { MEMBERS_HOME } from "@/lib/members/routes";
import { HOME_HERO } from "@/content/home";
import { AccmLines, MUTED_LINK, UuDiscordMutedLink } from "@/components/funnel/gate-lines";
import { FirstTouch } from "@/components/funnel/first-touch";

// ACCM-first gate (accm-first-gate-spec.md v2 §2 A). <title>/OG stay ACCM-free; the H1 is Ben's approved exception (D1).
export const metadata: Metadata = { title: { absolute: "GFX Trading System — gold trading, step by step" } };

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; deleted?: string }>;
}) {
  const sp = await searchParams;
  const justDeleted = sp.deleted === "1";
  const supabase = await createClient();
  const { membership } = await getMembership();
  const linked = membership !== "none";

  let profileName: string | null = null;
  if (linked) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user?.id ?? "").single();
    profileName = profile?.display_name ?? null;
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-8">
      {justDeleted && (
        <p role="status" className="rounded-lg border border-border bg-card p-4 text-sm">
          Na-delete na ang account mo. Salamat sa pag-aaral with GFX Society.
        </p>
      )}
      {linked ? (
        <section lang="fil" className="flex flex-col gap-4">
          <h1 className="text-3xl font-bold tracking-tight">{`Welcome back${profileName ? `, ${profileName}` : ""}!`}</h1>
          <Link href={MEMBERS_HOME} className={cn(buttonVariants({ variant: "default" }), "h-11 px-5")}>
            Ituloy →
          </Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link href="/dashboard" className={MUTED_LINK}>
              My dashboard
            </Link>
            <LogoutButton />
          </div>
        </section>
      ) : (
        <section lang="fil" className="flex flex-col gap-4" data-testid="home-hero">
          <span className="text-xs font-semibold uppercase tracking-widest text-primary">{HOME_HERO.eyebrow}</span>
          <h1 className="text-3xl font-bold tracking-tight">{HOME_HERO.h1}</h1>
          <p className="text-sm leading-6 text-muted-foreground">{HOME_HERO.body}</p>
          <div className="flex flex-col gap-2">
            <Link href="/accm" className={cn(buttonVariants({ variant: "default" }), "h-11 px-5")}>
              {HOME_HERO.gold}
            </Link>
            <AccmLines />
          </div>
          <div className="flex flex-col">
            <UuDiscordMutedLink page="home" />
            <Link href="/login" className={MUTED_LINK}>
              {HOME_HERO.login}
            </Link>
          </div>
        </section>
      )}

      {/* /tt and /go/<code> land here now (Design, PR85): keep first-touch UTM capture (sessionStorage only), as gold-starter did. */}
      <FirstTouch />
      <footer className="flex flex-col gap-1" data-testid="home-footer">
        <p className="text-xs text-muted-foreground" data-testid="risk-line">{RISK_LINE}</p>
      </footer>
    </div>
  );
}
