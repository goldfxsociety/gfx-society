/**
 * Card 2 (past UU signal) ships hidden. Both gates must be on before the card renders:
 * 1. NEXT_PUBLIC_LANDING_SAMPLE_SIGNAL=1
 * 2. LANDING_SAMPLE_SIGNAL is a recorded real past signal (never invented).
 * Ben picks the signal by date; leave the payload null until then.
 */
export type SampleSignal = {
  /** Date posted, Asia/Manila, as shown on the card (e.g. "12 Nov 2026"). */
  datePostedPht: string;
  /** Entry / SL / TP text as posted, usernames and avatars already redacted. No outcome, no P/L. */
  text: string;
  /** Channel / message link, recorded in public/landing/README.md. */
  sourceNote: string;
};

/** Null until Ben/Jarvis pick a real past signal by date. Do not invent a placeholder. */
export const LANDING_SAMPLE_SIGNAL: SampleSignal | null = null;

export const landingSampleSignalEnabled = () =>
  process.env.NEXT_PUBLIC_LANDING_SAMPLE_SIGNAL === "1" && LANDING_SAMPLE_SIGNAL !== null;
