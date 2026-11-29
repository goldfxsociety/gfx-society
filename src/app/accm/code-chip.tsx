"use client";
import { useState } from "react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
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
    <span className="inline-flex flex-col" aria-hidden={duplicate || undefined}>
      <button
        type="button"
        tabIndex={duplicate ? -1 : undefined}
        onClick={copy}
        aria-label={`Copy invitation code ${CODE}`}
        className={cn(buttonVariants({ variant: "outline" }), "h-11 font-mono select-all")}
      >
        Code: {CODE} ⧉
      </button>
      <span aria-live={duplicate ? undefined : "polite"} className="text-xs text-muted-foreground">
        {copied === "ok" ? ui.copied : copied === "manual" ? ui.manual : ""}
      </span>
    </span>
  );
}
