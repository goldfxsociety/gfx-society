import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { joinPath } from "@/lib/members/routes";
import { lockedRewritePath } from "@/lib/members/tier";

export type Membership = "active" | "grace" | "none";

/**
 * Effective membership of the logged-in user, from the SECURITY DEFINER RPC
 * public.my_membership() (own row only). Never reads the allowlist itself.
 * Any Academy session counts (password /login included); the DB requires a confirmed
 * email + consent + allowlist/grace. Returns "none" if logged out or if the RPC fails.
 */
export async function getMembership(): Promise<{ loggedIn: boolean; membership: Membership }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { loggedIn: false, membership: "none" };
  const { data, error } = await supabase.rpc("my_membership");
  if (error) {
    console.error("[members] my_membership failed", { code: error.code });
    return { loggedIn: true, membership: "none" };
  }
  const m = data === "active" || data === "grace" ? data : "none";
  return { loggedIn: true, membership: m };
}

/** Server-side gate for members-only pages. Not a member (or logged out) -> /system/join?next=<path>. */
export async function requireMember(path: string): Promise<Exclude<Membership, "none">> {
  const { loggedIn, membership } = await getMembership();
  // /system/join sends logged-out visitors to /login and keeps `next` (spec §4.1).
  if (!loggedIn || membership === "none") redirect(joinPath(path));
  return membership;
}

/**
 * ACCM-first gate backup (spec §1): the proxy already rewrites non-Linked visitors to /locked; this page-level check
 * covers anything the proxy missed (loading.tsx streams, so it can only redirect). Linked only.
 */
export async function requireLinked(path: string): Promise<Exclude<Membership, "none">> {
  const { membership } = await getMembership();
  if (membership === "none") redirect(lockedRewritePath(path));
  return membership;
}
