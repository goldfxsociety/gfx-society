"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { safeNextPath } from "@/lib/auth/safe-next";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CaptchaError, Turnstile } from "@/components/members/turnstile";
import { captchaBlocksSubmit, initialCaptchaState, isCaptchaError, withCaptcha, type CaptchaState } from "@/lib/auth/captcha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

// Friendly message when /auth/callback bounced here (QA L3).
const CALLBACK_ERRORS: Record<string, string> = {
  link_invalid:
    "That sign-in link is invalid or has expired. Kung na-confirm mo na ang email mo, log in with your password below.",
  missing_code: "That sign-in link is incomplete. Please log in below.",
};

function CallbackError() {
  const code = useSearchParams().get("error");
  const message = code ? CALLBACK_ERRORS[code] : undefined;
  return message ? (
    <p role="alert" className="text-sm text-red-600">
      {message}
    </p>
  ) : null;
}

/** Taglish, friendly login errors (logged-in audit #7). */
function loginErrorMessage(raw: string): string {
  if (/invalid login credentials/i.test(raw)) return "Mali ang email o password (invalid login). Try ulit.";
  if (/email not confirmed/i.test(raw)) return "I-confirm muna ang email mo. I-check ang inbox (pati Spam), tapos try ulit.";
  if (isCaptchaError(raw)) return "May problema sa pag-log in. Try ulit in a moment.";
  if (/rate limit|too many/i.test(raw)) return "Too many tries. Maghintay ng ilang minuto, tapos try ulit.";
  return "May problema sa pag-log in. Try ulit in a moment.";
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Turnstile (flag off: "off", login unchanged). Tokens are single-use: remount per attempt.
  const [captcha, setCaptcha] = useState<CaptchaState>(initialCaptchaState);
  const [attempt, setAttempt] = useState(0);


  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const options = withCaptcha(undefined, captcha.token);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      ...(options ? { options } : {}),
    });
    if (options) setAttempt((a) => a + 1);

    setLoading(false);

    if (error) {
      setError(loginErrorMessage(error.message));
      return;
    }

    // Back to where the learner was (safe relative `next` only), else /learning (logged-in audit #7).
    router.push(safeNextPath(new URLSearchParams(window.location.search).get("next"), "/learning"));
    router.refresh();
  }

  return (
    <div className="flex flex-1 items-center justify-center px-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle><h1 className="text-lg font-semibold">Log in</h1></CardTitle>
          <CardDescription>Welcome back to GFX Society.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                inputMode="email"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
                autoComplete="current-password"
              />
            </div>
            <Suspense fallback={null}>
              <CallbackError />
            </Suspense>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <Turnstile key={attempt} onState={setCaptcha} />
            <CaptchaError id="captcha-error-login" show={captcha.status === "error"} />
            <Button
              type="submit"
              disabled={loading || captchaBlocksSubmit(captcha)}
              className="h-12 w-full text-base"
              aria-describedby={captcha.status === "error" ? "captcha-error-login" : undefined}
            >
              {loading ? "Logging in..." : "Log in"}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="inline-flex min-h-11 items-center underline">
              Sign up
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
