// Offline unit test for the 1-minute Gold quiz (funnel simplify v3 AC10 / AC15).
import assert from "node:assert/strict";
import { questionsFor, scoreAnswers, bucketFor, levelFor, resultHeadline, correctId, QUIZ_RESULT } from "../src/lib/landing/gold-quiz.ts";

let n = 0;
const t = async (name, fn) => {
  n++;
  await fn();
  console.log("ok", n, name);
};

await t("4 questions in TL and EN, same ids, exactly one correct choice each", () => {
  for (const lang of ["tl", "en"]) {
    const qs = questionsFor(lang);
    assert.equal(qs.length, 4);
    assert.deepEqual(qs.map((q) => q.id), ["xauusd", "stop-loss", "max-risk", "cents"]);
    for (const q of qs) {
      assert.equal(q.choices.filter((c) => c.correct).length, 1);
      assert.ok(correctId(q));
    }
  }
});

await t("max-risk correct answer is 1%", () => {
  for (const lang of ["tl", "en"]) {
    const q = questionsFor(lang).find((q) => q.id === "max-risk");
    const right = q.choices.find((c) => c.correct);
    assert.equal(right.text, "1%");
  }
});

await t("score, bucket and level: 0-1 beginner, 2 basics, 3-4 ready", () => {
  const qs = questionsFor("tl");
  const all = Object.fromEntries(qs.map((q) => [q.id, correctId(q)]));
  assert.equal(scoreAnswers(qs, all), 4);
  assert.equal(bucketFor(4), "3-4");
  assert.equal(levelFor(4), "ready");
  assert.equal(resultHeadline("tl", "ready"), "Handa ka nang mag-practice sa cents");
  assert.equal(resultHeadline("en", "ready"), "You're ready to practice on a cents account");

  const none = {};
  assert.equal(scoreAnswers(qs, none), 0);
  assert.equal(bucketFor(0), "0-1");
  assert.equal(levelFor(0), "beginner");
  assert.equal(bucketFor(1), "0-1");
  assert.equal(bucketFor(2), "2");
  assert.equal(levelFor(2), "basics");
  assert.equal(resultHeadline("tl", "basics"), "May basics ka na");
  assert.equal(resultHeadline("tl", "beginner"), "Beginner");
});

await t("knowledge-only result line is verbatim; no income claim in the line itself beyond the denial", () => {
  assert.equal(QUIZ_RESULT.tl.knowledgeOnly, "Ito ang level ng kaalaman mo, hindi ng kikitain mo.");
  assert.equal(QUIZ_RESULT.en.knowledgeOnly, "This is your knowledge level, not what you'll earn.");
});

await t("quiz module and landing copy have no VIP, PDE, libre, free, demo first, or win-rate claims", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = (await readFile(new URL("../src/lib/landing/gold-quiz.ts", import.meta.url), "utf8"))
    + (await readFile(new URL("../src/content/landing.ts", import.meta.url), "utf8"));
  assert.doesNotMatch(src, /\bVIP\b|\bPDE\b|\blibre\b|\bfree\b|demo first|Demo muna|win-rate|win rate/i);
});

console.log(`\n${n} tests passed`);
