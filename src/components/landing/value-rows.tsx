import type { LandingCopy } from "@/content/landing";

const ICONS = [
  // Trading System
  <svg key="ts" viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 19V5m0 14h16M8 15V9m4 6V7m4 8v-4" strokeLinecap="round" />
  </svg>,
  // Gold Reset
  <svg key="gr" viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 19h16M7 19V9l5-4 5 4v10" strokeLinecap="round" strokeLinejoin="round" />
  </svg>,
  // Signals
  <svg key="sg" viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 12h3l2-5 4 10 2-5h5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>,
  // Community
  <svg key="cm" viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="9" cy="8" r="2.5" />
    <circle cx="16" cy="9" r="2" />
    <path d="M4.5 17c.5-2.2 2.4-3.5 4.5-3.5s4 1.3 4.5 3.5M14 13.7c1.6-.2 3.3.8 3.8 2.8" strokeLinecap="round" />
  </svg>,
];

export function ValueRows({ rows }: { rows: LandingCopy["membersGet"] }) {
  return (
    <ul className="flex flex-col gap-3" data-testid="value-rows">
      {rows.map((row, i) => (
        <li key={row.title} className="flex items-start gap-3 text-sm">
          {ICONS[i]}
          <span>
            <span className="font-medium text-foreground">{row.title}</span>
            <span className="block text-muted-foreground">{row.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
