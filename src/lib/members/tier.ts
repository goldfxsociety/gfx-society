/**
 * Explorer vs Linked tiers. ACCM-first gate (accm-first-gate-spec.md v2 §1) supersedes Sprint 3 §1–2 and #83:
 * the Academy, Gold Reset and /training are Linked-only. Pure logic, no I/O, so the gate rules
 * are unit-tested offline (scripts/test-tiers.mjs). The DB (public.has_course_access / my_payment_info / RLS) enforces
 * the same rules; this only decides redirects and which screen to show.
 *
 *  - guest:    logged out, or signed in with an unconfirmed email. Not a tier: login / confirm-email screens.
 *  - explorer: signed in, confirmed email, my_membership() = 'none'. Nothing beyond the gate (locked card).
 *  - linked:   my_membership() = 'active' | 'grace'. Academy, Gold Reset, /training and the paid-course path.
 * Funding is never part of the gate (§6.4). Matching is email-only (§6.3).
 */
import type { Membership } from "@/lib/members/membership";

export type Tier = "guest" | "explorer" | "linked";

/** Courses an Explorer may open. ACCM-first gate: none (Gold Reset is Linked-only too). Progress rows are kept. */
export const EXPLORER_COURSES: readonly string[] = [];
export const GOLD_RESET_PATH = "/courses/gold-reset";

export function tierFrom(s: { loggedIn: boolean; confirmed: boolean; membership: Membership }): Tier {
  if (s.membership === "active" || s.membership === "grace") return "linked";
  return s.loggedIn && s.confirmed ? "explorer" : "guest";
}

export function isExplorerCourse(slug: string): boolean {
  return EXPLORER_COURSES.includes(slug);
}

/**
 * A Gold Reset learning path: the course page, a lesson, or its capstone. Never /pay or /placement.
 * Used for the post-consent `next` (§2.2: a no_match after consent still opens Gold Reset).
 */
export function isGoldResetPath(p: string | null | undefined): boolean {
  const m = /^\/courses\/gold-reset(?:\/([^/?#]+))?\/?(?:[?#].*)?$/.exec(p ?? "");
  return Boolean(m) && m![1] !== "pay" && m![1] !== "placement";
}

export type CourseRoute = "allow" | "locked";

const isLinked = (m: Membership) => m === "active" || m === "grace";

/**
 * HTTP gate for /courses/<slug>[/<sub>] (course page, lesson, capstone, pay, placement), before S8 (bought-course) checks.
 * Linked: allow (the DB still requires a purchase for paid lessons). Everyone else: the /locked card.
 */
export function courseRouteAccess(s: { membership: Membership }): CourseRoute {
  return isLinked(s.membership) ? "allow" : "locked";
}

/** /training: Linked only (ACCM-first gate). */
export function trainingRouteAccess(s: { membership: Membership }): CourseRoute {
  return isLinked(s.membership) ? "allow" : "locked";
}

/** The Academy (all levels + lessons, Gold Starter PH/EN), /start, /diagnostic*, /learning, /dashboard*: Linked only. */
export function academyRouteAccess(s: { membership: Membership }): CourseRoute {
  return isLinked(s.membership) ? "allow" : "locked";
}

/**
 * Routes that serve the /locked card to non-Linked visitors (spec §1). `/courses` (the list) and `/resources` stay open.
 * The proxy rewrites (URL kept) to /locked?next=<path>; EN Gold Starter adds lang=en.
 */
export const LOCKED_ROUTES: readonly RegExp[] = [
  /^\/academy(?:\/.*)?$/,
  /^\/en\/academy\/gold-starter\/?$/,
  /^\/start\/?$/,
  /^\/diagnostic(?:\/.*)?$/,
  /^\/learning\/?$/,
  /^\/dashboard(?:\/.*)?$/,
  /^\/training\/?$/,
  /^\/courses\/[^/]+(?:\/.*)?$/,
];

export function isLockedPath(path: string): boolean {
  return LOCKED_ROUTES.some((r) => r.test(path));
}

/** The /locked rewrite target for a locked path (lang=en for the EN Gold Starter twin). */
export function lockedRewritePath(path: string): string {
  const en = path.startsWith("/en/");
  return `/locked?next=${encodeURIComponent(path)}${en ? "&lang=en" : ""}`;
}

export type HomeGold =
  | { kind: "lesson" }        // "Ituloy →" to the current lesson (Gold Reset or an owned course)
  | { kind: "finished" }      // course end action (capstone / review) of a course that is not Gold Reset
  | { kind: "link" }          // Explorer who finished Gold Reset with nothing else unlocked: gold "I-link ..."
  | { kind: "none" };

/**
 * The one gold CTA on the /training home (§2.1). `action` is the resolved continue action of the current course.
 * Explorer outline "Link" shows whenever the gold is not itself the Link button and there is no active request.
 * Gold Reset itself is never gated on join-v2 consent.
 */
export function homeGold(s: {
  tier: Tier;
  action: "lesson" | "capstone" | "review" | "empty";
}): { gold: HomeGold; outlineLink: boolean } {
  if (s.action === "lesson") return { gold: { kind: "lesson" }, outlineLink: s.tier === "explorer" };
  if (s.tier === "explorer" && (s.action === "review" || s.action === "empty")) return { gold: { kind: "link" }, outlineLink: false };
  if (s.action === "capstone" || s.action === "review") return { gold: { kind: "finished" }, outlineLink: s.tier === "explorer" };
  return { gold: { kind: "none" }, outlineLink: s.tier === "explorer" };
}
