import Link from "next/link";
import { AccmLink } from "@/components/partners/accm-link";
import { buttonVariants } from "@/components/ui/button";
import { LANDING_COPY, LANDING_COPY_EN } from "@/content/landing";
import { cn } from "cn";

/** Two equal-size buttons (spec §0 exception): one gold Register, one outline Transfer. h-12, full width, stacked. */
export function AccmCtaPair({
  lang,
  registerHref,
  transferHref,
}: {
  lang: "tl" | "en";
  registerHref: string | null;
  transferHref: string;
}) {
  const c = lang === "en" ? LANDING_COPY_EN : LANDING_COPY;
  const gold = cn(buttonVariants({ variant: "default" }), "flex h-12 w-full items-center justify-center");
  const outline = cn(buttonVariants({ variant: "outline" }), "flex h-12 w-full items-center justify-center");
  return (
    <div className="flex w-full flex-col gap-2" data-testid="accm-cta-pair">
      {registerHref ? (
        <AccmLink href={registerHref} className={gold}>
          {c.register}
        </AccmLink>
      ) : (
        <p className="text-sm text-muted-foreground" role="status">
          {c.unavailable}
        </p>
      )}
      <Link href={transferHref} className={outline}>
        {c.transfer}
      </Link>
    </div>
  );
}
