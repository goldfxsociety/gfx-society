"use client";

import { useMemo, useState } from "react";
import { AccmCtaPair } from "@/components/landing/cta-pair";
import { buttonVariants } from "@/components/ui/button";
import { gfxEvent } from "@/lib/analytics/events";
import {
  bucketFor,
  levelFor,
  questionsFor,
  resultHeadline,
  scoreAnswers,
  QUIZ_RESULT,
  type QuizLang,
} from "@/lib/landing/gold-quiz";
import { LANDING_COPY, LANDING_COPY_EN } from "@/content/landing";
import { cn } from "cn";

export function GoldQuiz({
  lang,
  registerHref,
  transferHref,
}: {
  lang: QuizLang;
  registerHref: string | null;
  transferHref: string;
}) {
  const questions = useMemo(() => questionsFor(lang), [lang]);
  const copy = lang === "en" ? LANDING_COPY_EN : LANDING_COPY;
  const ui = QUIZ_RESULT[lang];
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<null | { score: number }>(null);

  const q = questions[step];
  const picked = q ? answers[q.id] : undefined;

  const finish = (finalAnswers: Record<string, string>) => {
    const score = scoreAnswers(questions, finalAnswers);
    // One custom event, score bucket only — no answers, no storage.
    gfxEvent("quiz_complete", { bucket: bucketFor(score) });
    setResult({ score });
  };

  if (result) {
    const level = levelFor(result.score);
    return (
      <div className="flex flex-col gap-3" data-testid="gold-quiz-result">
        <p className="text-lg font-semibold">{resultHeadline(lang, level)}</p>
        <p className="text-sm text-muted-foreground">{ui.knowledgeOnly}</p>
        <AccmCtaPair lang={lang} registerHref={registerHref} transferHref={transferHref} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="gold-quiz">
      <p className="text-xs text-muted-foreground">
        {copy.quizIntro} {step + 1}/{questions.length}
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-foreground">{q.prompt}</legend>
        {q.choices.map((choice) => {
          const id = `${q.id}-${choice.id}`;
          return (
            <label
              key={choice.id}
              htmlFor={id}
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2 text-sm"
            >
              <input
                id={id}
                type="radio"
                name={q.id}
                value={choice.id}
                checked={picked === choice.id}
                onChange={() => setAnswers((a) => ({ ...a, [q.id]: choice.id }))}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
              <span>{choice.text}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="flex flex-col gap-2 sm:flex-row">
        {step > 0 && (
          <button type="button" className={cn(buttonVariants({ variant: "outline" }), "h-12 w-full")} onClick={() => setStep((s) => s - 1)}>
            {ui.back}
          </button>
        )}
        {step < questions.length - 1 ? (
          <button
            type="button"
            className={cn(buttonVariants({ variant: "outline" }), "h-12 w-full")}
            disabled={!picked}
            onClick={() => setStep((s) => s + 1)}
          >
            {ui.next}
          </button>
        ) : (
          <button
            type="button"
            className={cn(buttonVariants({ variant: "outline" }), "h-12 w-full")}
            disabled={!picked}
            onClick={() => finish(answers)}
          >
            {ui.submit}
          </button>
        )}
      </div>
    </div>
  );
}
