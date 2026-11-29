import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Membership } from "@/lib/members/membership";
import { MEMBERS_HOME, joinPath } from "@/lib/members/routes";
import { academyRouteAccess, courseRouteAccess, isLockedPath, lockedRewritePath, trainingRouteAccess } from "@/lib/members/tier";

/**
 * HTTP-level gate for slice 2 (QA #55 P3): real 307s for members-only paths and a real 404 for
 * /admin/payments, decided before any streaming (app/loading.tsx makes page-level redirects a 200).
 * ACCM-first gate (accm-first-gate-spec.md v2 §1): every locked route (Academy, Gold Starter PH/EN, /start, /diagnostic*,
 * /learning, /dashboard*, /training, /courses/<slug>/*) is Linked-only. Non-Linked visitors (guest, Explorer, pending
 * request) get a REWRITE to /locked?next=<path> (URL kept, noindex), the same card for all three.
 * Pages and the DB (RLS, my_membership, is_admin) still enforce the same rules.
 */

export async function trainingGate(request: NextRequest, response: NextResponse): Promise<NextResponse | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null; // HEAD = GET (QA #57 P3)
  const path = request.nextUrl.pathname;
  const legacyHome = path === "/system/members" || path === "/system/members/";
  const admin = path === "/admin/payments" || path.startsWith("/admin/payments/");
  const members = isLockedPath(path);
  if (!legacyHome && !admin && !members) return null;

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { fetch: (u, o) => fetch(u, { ...o, cache: "no-store" }) },
    cookies: { getAll: () => request.cookies.getAll(), setAll: () => {} },
  });
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);

  const go = (to: string, status: 307 | 404 = 307) => {
    const res = status === 404 ? NextResponse.rewrite(new URL("/_gfx-not-found", request.url)) : NextResponse.redirect(new URL(to, request.url), 307);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (admin) {
    if (!loggedIn) return go("", 404);
    const { data: isAdmin, error } = await supabase.rpc("is_admin");
    return !error && isAdmin === true ? null : go("", 404);
  }
  const locked = () => {
    const res = NextResponse.rewrite(new URL(lockedRewritePath(path), request.url));
    res.headers.set("X-Robots-Tag", "noindex");
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };
  if (!loggedIn) return legacyHome ? go(`/login?next=${encodeURIComponent(MEMBERS_HOME)}`) : locked();
  // Any logged-in session (Academy password /login included); the DB decides membership.
  const { data: ms, error } = await supabase.rpc("my_membership");
  const membership: Membership = !error && (ms === "active" || ms === "grace") ? ms : "none";
  if (legacyHome) return go(membership !== "none" ? MEMBERS_HOME : joinPath(null));

  const course = path.match(/^\/courses\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (course) {
    if (courseRouteAccess({ membership }) === "allow") return null;
    // S8 = A: a removed member keeps the course page, lessons + capstone of a bought course (not /pay or /placement).
    const sub = course[2] ? decodeURIComponent(course[2]) : "";
    if (sub !== "pay" && sub !== "placement") {
      const { data: info } = await supabase.rpc("my_payment_info", { p_course_slug: decodeURIComponent(course[1]) });
      if ((info as { state?: string } | null)?.state === "approved") return null;
    }
    return locked();
  }
  if (path === "/training" || path === "/training/") return trainingRouteAccess({ membership }) === "allow" ? null : locked();
  return academyRouteAccess({ membership }) === "allow" ? null : locked();
}
