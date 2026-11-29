import { MEMBERS_CONSENT_VERSION } from "@/content/members-gate";
import type { ConsentResult } from "@/lib/members/consent-flow";
import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * If join-v2 consent is already on file, or was ticked on the signup form (user metadata),
 * record/re-check the allowlist. "skipped" means the visitor still needs the join tick.
 */
export async function applyJoinConsent(
  supabase: SupabaseClient,
  user: User,
): Promise<ConsentResult | "skipped"> {
  const fromSignup = user.user_metadata?.join_consent_version === MEMBERS_CONSENT_VERSION;
  const { data, error } = await supabase.rpc("my_join_state");
  if (error) return "error";
  const onFile = (data as { consent?: unknown } | null)?.consent === true;
  if (!onFile && !fromSignup) return "skipped";
  const { data: result, error: recErr } = await supabase.rpc("record_member_consent", {
    p_version: MEMBERS_CONSENT_VERSION,
  });
  if (recErr) return "error";
  if (result === "active" || result === "no_match" || result === "unverified_email" || result === "rate_limited") {
    return result;
  }
  if (result === "none") return "login_required";
  return "error";
}
