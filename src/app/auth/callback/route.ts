import { NextResponse } from "next/server";
import type { EmailOtpType } from "@/lib/auth/safe-next";
import { callbackRedirect } from "@/lib/auth/safe-next";
import { createClient } from "@/lib/supabase/server";

// Email confirmation / email link landing. Logic (same-origin, safe `next`) lives in callbackRedirect
// so it is unit-tested offline (scripts/test-signup-confirm.mjs).
// token_hash + type uses verifyOtp (cross-device). `code` still uses the PKCE exchange.
export async function GET(request: Request) {
  const to = await callbackRedirect(
    request.url,
    async (code) => {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return !error;
    },
    async (tokenHash, type: EmailOtpType) => {
      const supabase = await createClient();
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      return !error;
    },
  );
  return NextResponse.redirect(to);
}
