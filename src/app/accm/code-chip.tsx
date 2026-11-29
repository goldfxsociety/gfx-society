"use client";
import { useState } from "react";
import { CODE_CHIP_UI } from "@/content/accm-guide";

/** ACCM-first gate (spec §2 C): the 5-tick self-check no longer gates registration; only the invitation-code chip stays. */
const CODE = "bqqaoy";

/** `duplicate`: a second, visual-only copy of the chip; hidden from screen readers and keyboard so the code is announced once. */
export function CodeChip({ duplicate = false, lang = "tl" }: { duplicate?: boolean; lang?: "tl" | "en" }) {
  const ui = CODE_CHIP_UI[lang];
  const [copied, setCopied] = useState<"" | "ok" | "manual">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CODE);
      setCopied("ok");
    } catch {
      setCopied("manual");
    }
    setTimeout(() => setCopied(""), 2000);
  };
  return (
    <span className="inline-flex flex-col" data-testid="code-chip" aria-hidden={duplicate || undefined}>
      <span className="inline-flex items-center">
        <span className="font-mono">Code: {CODE}</span>
        <button
          type="button"
          tabIndex={duplicate ? -1 : undefined}
          onClick={copy}
          aria-label={`Copy invitation code ${CODE}`}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5h10" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </span>
      <span aria-live={duplicate ? undefined : "polite"} className="text-xs text-muted-foreground">
        {copied === "ok" ? ui.copied : copied === "manual" ? ui.manual : ""}
      </span>
    </span>
  );
}
