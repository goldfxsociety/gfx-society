import type { NextConfig } from "next";

// Security headers (QA B3). The CSP is enforced. It allows:
// - Next.js inline bootstrap scripts/styles ('unsafe-inline'; no nonce, so pages stay static/cacheable)
// - Vercel Web Analytics (va.vercel-scripts.com script, /_vercel/insights same-origin beacons)
// - Supabase REST/Auth/Realtime (https + wss on *.supabase.co)
// Tighten to nonces later if/when we add a nonce-based proxy.
const isDev = process.env.NODE_ENV !== "production";
// Cloudflare Turnstile (invisible CAPTCHA) is allowed ONLY when its flag is set at build time.
// Flag off: the CSP is exactly as before (frame-src 'none', no Cloudflare origin).
const TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? " https://challenges.cloudflare.com" : "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://va.vercel-scripts.com${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://va.vercel-scripts.com https://vitals.vercel-insights.com",
  TURNSTILE ? `frame-src${TURNSTILE}` : "frame-src 'none'",
  "media-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), magnetometer=(), gyroscope=(), accelerometer=(), browsing-topics=(), interest-cohort=()",
  },
];

// Short vanity links (temporary 307 redirects; edit this list to change targets).
// Keep them out of the sitemap. Destinations keep their UTM tags.
const SHORT_LINKS: { source: string; destination: string }[] = [
  {
    source: "/tt",
    destination:
      // ACCM-first gate (Design, PR85): land on the gate home; same UTMs as before.
      "/?utm_source=tiktok&utm_medium=bio&utm_campaign=gold_pilot_2026q4&utm_content=tt_bio",
  },
];

/** Permanent (301) redirects for renamed lesson slugs (cents pivot, Oct 2026). Lesson ids unchanged. */
const RENAMED_LESSONS: { source: string; destination: string }[] = [
  {
    source: "/academy/elementary/demo-account-your-practice-ground",
    destination: "/academy/elementary/cents-account-your-first-real-money-practice",
  },
  {
    source: "/academy/graduation/demo-vs-live-account",
    destination: "/academy/graduation/real-money-and-your-emotions",
  },
];

const nextConfig: NextConfig = {
  async redirects() {
    return [
      ...SHORT_LINKS.map((l) => ({ ...l, permanent: false as const })),
      ...RENAMED_LESSONS.map((l) => ({ ...l, statusCode: 301 as const })),
      // Funnel simplify v3: fork + ?step= pages collapse to the landings. /accm/transfer is not matched.
      { source: "/accm", destination: "/", permanent: true },
      { source: "/en/accm", destination: "/en", permanent: true },
    ];
  },
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // QA N1: the ACCM confirm page never sends a Referer (overrides the global policy; listed last so it wins),
      // and is never indexed (header + the page's metadata robots).
      {
        source: "/system/join/confirm",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
