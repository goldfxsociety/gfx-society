/**
 * Only allow same-site relative redirect targets (QA L3): must start with a
 * single "/", no "//" (protocol-relative), no backslashes, no scheme, no
 * control characters. Anything else falls back to `fallback`.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(next)) return fallback;
  return next;
}

/**
 * emailRedirectTo for signUp (QA F1): always NEXT_PUBLIC_SITE_URL's own /auth/callback (never the request
 * Origin/Host), carrying a safe relative `next` (unsafe or missing -> `fallbackNext`). The callback re-checks
 * `next` with safeNextPath. Supabase Auth still checks the final URL against its Redirect URLs allow list.
 */
export function emailConfirmRedirect(
  next: string | null | undefined,
  siteUrl: string,
  fallbackNext = "/?welcome=new",
): string {
  return `${siteUrl.replace(/\/+$/, "")}/auth/callback?next=${encodeURIComponent(safeNextPath(next, fallbackNext))}`;
}

/** Email OTP types accepted on /auth/callback (token_hash + type). Matches supabase-js EmailOtpType. */
export const EMAIL_OTP_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
export type EmailOtpType = (typeof EMAIL_OTP_TYPES)[number];
export function isEmailOtpType(v: string | null): v is EmailOtpType {
  return Boolean(v && (EMAIL_OTP_TYPES as readonly string[]).includes(v));
}

/**
 * Where /auth/callback sends the browser.
 *  - `token_hash` + `type`: `verify` = supabase.auth.verifyOtp (works across devices; no PKCE cookie).
 *  - else `code`: `exchange` = supabase.auth.exchangeCodeForSession (PKCE).
 * Always same-origin: missing token / failed verify or exchange -> /login with a neutral error, success -> safe `next`.
 */
export async function callbackRedirect(
  requestUrl: string,
  exchange: (code: string) => Promise<boolean>,
  verify?: (tokenHash: string, type: EmailOtpType) => Promise<boolean>,
): Promise<string> {
  const { searchParams, origin } = new URL(requestUrl);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  if (tokenHash) {
    if (!verify || !isEmailOtpType(type)) return `${origin}/login?error=link_invalid`;
    if (!(await verify(tokenHash, type))) return `${origin}/login?error=link_invalid`;
    return `${origin}${next}`;
  }
  if (!code) return `${origin}/login?error=missing_code`;
  if (!(await exchange(code))) return `${origin}/login?error=link_invalid`;
  return `${origin}${next}`;
}
