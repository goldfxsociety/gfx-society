import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { LogoutButton } from "@/components/auth/logout-button";
import { cn } from "cn";
import { RISK_LINE } from "@/config/training";
import { getMembership } from "@/lib/members/membership";
import { MEMBERS_HOME } from "@/lib/members/routes";
import { FirstTouch } from "@/components/funnel/first-touch";
import { DiscordPrep } from "@/components/landing/discord-prep";
import { GuestLanding } from "@/components/landing/guest-landing";
import { LANDING_TITLE } from "@/content/landing";
import { MUTED_LINK } from "@/components/funnel/gate-lines";

export const metadata: Metadata = {
  title: { absolute: LANDING_TITLE },
  alternates: { canonical: "/", languages: { en: "/en", "fil-PH": "/", "x-default": "/" } },
};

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
          <Link href={MEMBERS_HOME} className={cn(buttonVariants({ variant: "default" }), "h-12 px-5")}>
            Ituloy →
          </Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link href="/dashboard" className={MUTED_LINK}>
              My dashboard
            </Link>
            <LogoutButton />
          </div>
          <DiscordPrep lang="tl" />
          <footer className="flex flex-col gap-1" data-testid="home-footer">
            <p className="text-xs text-muted-foreground" data-testid="risk-line">{RISK_LINE}</p>
          </footer>
        </section>
      ) : (
        <GuestLanding lang="tl" />
      )}

      {/* /tt and /go/<code> land here now (Design, PR85): keep first-touch UTM capture (sessionStorage only). */}
      <FirstTouch />
    </div>
  );
}
