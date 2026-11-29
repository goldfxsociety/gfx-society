/**
 * Members ecosystem Phase 1 MVP copy (spec v2.1 §5, Ben-approved 2 Nov 2026). Members pages are Taglish.
 * Copy rules (§3.4): no dates beyond the grace badge, no IB/partner line (D3), no performance claims. Counts only.
 */
export const ME = {
  eyebrow: "GFX Trading System",
  welcome: (first: string | null) => (first ? `Welcome back, ${first}.` : "Welcome back."),
  // Sprint 3 tiers (explorer-linked-tiers-spec v1.1 §3). Badge text is the tier name; grace keeps its PHT date.
  badgeExplorer: "Explorer",
  badgeActive: "Linked",
  badgeGrace: (date: string) => `Linked hanggang ${date}`,
  heroLabel: "Ituloy ang lesson mo",
  heroCta: "Ituloy →",
  heroEmpty: "Simulan sa Gold Reset.",
  chipLessons: (n: number, m: number) => `${n}/${m} lessons`,
  // Spec §6 A1 + Jarvis: no pass mark is set, so the chip counts quizzes done, not passed.
  chipQuiz: (n: number) => `${n} quiz done`,
  chipCapstone: (done: boolean) => `Capstone: ${done ? "tapos" : "hindi pa"}`,
  railTitle: "Curriculum",
  railDone: (n: number, m: number) => `${n} / ${m} lessons tapos`,
  current: "Current",
  states: { done: "Tapos", in_progress: "Ginagawa pa", not_started: "Hindi pa nasisimulan" },
  legend: { done: "Tapos", in_progress: "Ginagawa", not_started: "Hindi pa" },
  lockedUnpaid: "🔒 Bilhin para mabuksan ang course na ito.",
  /** Paid course seen by an Explorer (spec §3): Link, never Buy. */
  lockedExplorer: "Available 'pag naka-link na ang ACCM account mo.",
  /** Logged out / unconfirmed on paid courses (amendment v1.2 (1)): main's copy, verbatim. No ACCM mention. */
  membersOnlyCourses: "Members-only ang courses. I-verify muna ang member email mo.",
  membersOnlyCourse: "Members-only ito. I-verify ang member email mo.",
  verifyCta: "Verify membership →",
  lockedNoContent: "🔒 Inaayos pa ang lessons nito.",
  prereq: (course: string) => `Tapusin muna ang ${course} o ipasa ang placement quiz.`,
  quizTag: "Quiz",
  capstoneRow: "Capstone",
  nav: { home: "Home", courses: "Courses", account: "Account", tools: "Tools", navigate: "Navigate", modules: "Modules", later: "Paparating pa" },
  // Member home, 4 cards (simplicity spec v2 P1.3 + UU partner cutover). Signals links to the UU invite; not gold,
  // no badge, no dates, no performance claims. Hidden when the invite is null.
  home: {
    lead: "Ituloy ang training mo.",
    // Sprint 3 (spec §3). Explorer = signed in, not linked yet. No IB line here (members area).
    // ACCM-first gate: Explorers no longer reach /training (locked card); kept neutral, no price word.
    explorerLead: "I-link ang ACCM account mo para mabuksan ang Academy at Trading System.",
    linkCta: "I-link ang ACCM account mo →",
    pendingStatus: "Iche-check namin ang ACCM account mo. I-refresh lang ang page anytime.",
    pendingLink: "Tingnan ang request",
    linkedStatus: "Naka-link na ang ACCM account mo.",
    flipBanner: "Linked na ang ACCM account mo.",
    /** F. One-time line after a match (?linked=1), ACCM-first gate spec v2 §2 F. */
    linkedNow: "Naka-link na ang account mo. Bukas na ang Academy at Trading System.",
    loadError: "Hindi ma-load ang page. Subukan ulit.",
    retry: "Subukan ulit",
    continueTitle: "Continue training",
    coursesTitle: "Courses",
    coursesLine: "Gold Reset at iba pang courses.",
    signalsTitle: "Signals",
    signalsLine: "Live signals sa Universe Unlimited",
    accountTitle: "Account",
    accountLine: "Settings at mga nabili mong courses.",
  },
} as const;

export const STATE_ICON = { done: "✓", in_progress: "◐", not_started: "○" } as const;
