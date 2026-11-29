/**
 * 1-minute Gold quiz: knowledge only, no network except one analytics event at the end,
 * nothing written to storage. Pure logic so it can be unit-tested offline.
 */

export type QuizLang = "tl" | "en";
export type QuizBucket = "0-1" | "2" | "3-4";
export type QuizLevel = "beginner" | "basics" | "ready";

export type QuizChoice = { id: string; text: string; correct?: boolean };
export type QuizQuestion = { id: string; prompt: string; choices: QuizChoice[] };

const TL: QuizQuestion[] = [
  {
    id: "xauusd",
    prompt: "Ano ang XAUUSD?",
    choices: [
      { id: "a", text: "Ang Gold, naka-presyo sa US dollar." , correct: true },
      { id: "b", text: "Stock ticker ng isang gold mining company." },
      { id: "c", text: "Crypto pair." },
      { id: "d", text: "Oil contract." },
    ],
  },
  {
    id: "stop-loss",
    prompt: "Ano ang ginagawa ng stop loss?",
    choices: [
      { id: "a", text: "Sinisiguro nito ang kita sa trade." },
      { id: "b", text: "Isinasara nito ang trade sa set na presyo para limitahan ang loss.", correct: true },
      { id: "c", text: "Dinadagdagan nito ang lot size pagkatapos ng talo." },
      { id: "d", text: "Hindi mo na kailangang i-watch ang risk." },
    ],
  },
  {
    id: "max-risk",
    prompt: "Ano ang max risk per trade na tinuturo rito?",
    choices: [
      { id: "a", text: "10%" },
      { id: "b", text: "50%" },
      { id: "c", text: "1%", correct: true },
      { id: "d", text: "Kahit magkano, basta kaya mo ngayon." },
    ],
  },
  {
    id: "cents",
    prompt: "Ano ang cents account?",
    choices: [
      { id: "a", text: "Practice account na play money lang." },
      { id: "b", text: "Account na hindi pwedeng mag-loss." },
      { id: "c", text: "Real-money account na naka-cents ang balance, kaya maliit ang taya habang natututo ka. Real pa rin ang losses.", correct: true },
      { id: "d", text: "Account na walang stop loss." },
    ],
  },
];

const EN: QuizQuestion[] = [
  {
    id: "xauusd",
    prompt: "What is XAUUSD?",
    choices: [
      { id: "a", text: "Gold, priced in US dollars.", correct: true },
      { id: "b", text: "The stock ticker of a gold mining company." },
      { id: "c", text: "A crypto pair." },
      { id: "d", text: "An oil contract." },
    ],
  },
  {
    id: "stop-loss",
    prompt: "What does a stop loss do?",
    choices: [
      { id: "a", text: "It guarantees a profit on the trade." },
      { id: "b", text: "It closes the trade at a set price to limit the loss.", correct: true },
      { id: "c", text: "It increases the lot size after a loss." },
      { id: "d", text: "It means you no longer need to watch risk." },
    ],
  },
  {
    id: "max-risk",
    prompt: "What is the max risk per trade taught here?",
    choices: [
      { id: "a", text: "10%" },
      { id: "b", text: "50%" },
      { id: "c", text: "1%", correct: true },
      { id: "d", text: "Whatever you can afford that day." },
    ],
  },
  {
    id: "cents",
    prompt: "What is a cents account?",
    choices: [
      { id: "a", text: "A practice account that uses play money only." },
      { id: "b", text: "An account that cannot lose." },
      { id: "c", text: "A real-money account with the balance in cents, so the stake stays small while you learn. Losses are still real.", correct: true },
      { id: "d", text: "An account that doesn't use a stop loss." },
    ],
  },
];

export const QUIZ_RESULT = {
  tl: {
    beginner: "Beginner",
    basics: "May basics ka na",
    ready: "Handa ka nang mag-practice sa cents",
    knowledgeOnly: "Ito ang level ng kaalaman mo, hindi ng kikitain mo.",
    submit: "Tingnan ang result",
    next: "Sunod",
    back: "Bumalik",
  },
  en: {
    beginner: "Beginner",
    basics: "You've got the basics",
    ready: "You're ready to practice on a cents account",
    knowledgeOnly: "This is your knowledge level, not what you'll earn.",
    submit: "See result",
    next: "Next",
    back: "Back",
  },
} as const;

export const questionsFor = (lang: QuizLang): QuizQuestion[] => (lang === "en" ? EN : TL);

export const correctId = (q: QuizQuestion): string => {
  const id = q.choices.find((c) => c.correct)?.id;
  if (!id) throw new Error(`quiz question ${q.id} has no correct choice`);
  return id;
};

export const scoreAnswers = (questions: QuizQuestion[], answers: Record<string, string>): number =>
  questions.reduce((n, q) => n + (answers[q.id] === correctId(q) ? 1 : 0), 0);

export const bucketFor = (score: number): QuizBucket => (score <= 1 ? "0-1" : score === 2 ? "2" : "3-4");

export const levelFor = (score: number): QuizLevel =>
  score <= 1 ? "beginner" : score === 2 ? "basics" : "ready";

export const resultHeadline = (lang: QuizLang, level: QuizLevel): string => QUIZ_RESULT[lang][level];
