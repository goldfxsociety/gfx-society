# Landing assets (ACCM funnel simplify)

Capture and redaction checklist (manual review before merge). None of these frames may show an MT5 title bar, account number, broker/server name, balance, equity, P/L, open-position P/L labels, Discord usernames or avatars.

## Hero — TRXProScalper livestream

- File: `trxproscalper-hero.webp` (1080px wide WebP).
- Source: Design's approved final still, `/workspace/gfx/design/assets/trxproscalper-hero-final.png` only (not `-crop.png` or `-raw.png`). MT5 title bar removed; mt4trx.com branding covered. Exported 29 Nov 2026.
- Alt: `TRXProScalper indicator on a XAUUSD M1 chart (third-party tool)`.
- On-page label: `Third-party tool` (plus `· UU Discord`).
- Redaction check: no title bar, account no., broker/server, balance, equity, P/L, or usernames in the exported frame.

## Gold Reset teaser (card 1) — pending

- Expected file: `gold-reset-teaser.mp4` (≤20 s, ≤3 MB, muted, captions in `gold-reset-teaser.vtt`, optional poster `gold-reset-teaser-poster.webp`).
- Must be cut from the course trailer/intro only — never a gated-storage or signed URL, never lesson audio-script beyond the intro.
- No trailer/intro cut was on the box at build time, so `LANDING_TEASER_AVAILABLE` in `src/components/landing/tikim-cards.tsx` stays `false`. The card still ships with its title and body. Flip the flag when the cut is added.
- No request is made to Supabase storage or `/courses/*` from `/`.

## Sample AI Gold signal (card 2) — hidden behind a flag

- The card does not render unless both are set:
  1. Env: `NEXT_PUBLIC_LANDING_SAMPLE_SIGNAL=1` (off by default; rebuild after setting).
  2. `LANDING_SAMPLE_SIGNAL` in `src/lib/landing/sample-signal.ts` is a recorded real past signal (date in Asia/Manila, entry/SL/TP as posted, usernames redacted). Leave it `null` until Ben picks one by date. Never invent a signal, date, or result. No outcome, no P/L, no "hit TP".
- When a real signal is picked, record the source channel and message link here, plus the date posted (PHT).

## Other screenshots (spec §3.2) — pending

Trading System home (chips only), Gold Reset module list, and a UU Discord channel list with usernames redacted were not captured: they need a staff test account with no real balance on screen. The landing uses icon + one-line rows for those four items instead. Add any later frames to this folder and tick the redaction checklist above.
