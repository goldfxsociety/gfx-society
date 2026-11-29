/** Non-Linked home hero. Strings live in content/landing.ts (funnel simplify v3); this re-exports them for existing imports. */
import { LANDING_COPY } from "@/content/landing";

export const HOME_HERO = {
  eyebrow: LANDING_COPY.eyebrow,
  h1: LANDING_COPY.h1,
  body: LANDING_COPY.lead,
  gold: LANDING_COPY.register,
  login: LANDING_COPY.login,
} as const;
