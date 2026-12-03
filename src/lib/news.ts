/**
 * "Novinka" notices on Dnes: after a bigger change, or a personal note to one learner. To announce one, add an entry
 * (stable id, date). Each learner sees the newest one meant for her (`learners`; everyone when absent) that she hasn't
 * dismissed; dismissals live in her settings (`seenNews`), so they hold on every device. A learner who only started
 * after the date never sees it. Texts may use live numbers (`NewsContext`), so they stay true on the day she reads
 * them; `link` points to a page (her "Jak na to do soboty" page, src/lib/guide.ts).
 */
import type { PointWithTopic } from "@/content/schema";
import type { PointState } from "@/engine/types";
import { addDays, dayDiff, dayKey, daysUntilExam } from "@/engine/time";
import { REVIEW_DAYS } from "@/engine/planner";
import type { Buddy } from "./buddy";
import { plural } from "./format";
import type { LearnerId } from "./learner";

export type NewsContext = {
  /** Key (tier A) points she hasn't met yet, and all key points. */
  keyLeft: number;
  keyTotal: number;
  /** Study days left with new material, today included (0 on the review day(s) before the exam, REVIEW_DAYS). */
  newDays: number;
  /** The last day with new material, for "do středy" (genitive weekday); null once it has passed. */
  lastNewDay: string | null;
  /** The review day(s) before the exam, for "čtvrtek už patří opakování" (nominative; "středa a čtvrtek" for two). */
  reviewDays: string;
  /** The exam's weekday as an adjective, for "před páteční zkouškou". */
  examAdj: string;
  /** Her answers in the last 7 study days. */
  week: number;
  /** The other learner's label and answers in the last 7 study days (null without another learner). */
  buddy: { label: string; week: number } | null;
};

/** Plain text, or text built from her live numbers. */
export type Text = string | ((c: NewsContext) => string);
export const text = (t: Text, c: NewsContext): string => (typeof t === "string" ? t : t(c));

export type NewsItem = {
  id: string;
  date: string;
  /** Only for these learners; everyone when absent. */
  learners?: LearnerId[];
  title: Text;
  body: Text;
  button: string;
  /** A second answer beside `button`; it closes the notice the same way. */
  altButton?: string;
  /** A link under the text, e.g. to her "Jak na to do soboty" page (GUIDE_HREF in src/lib/guide.ts). */
  link?: { label: string; href: string };
};

export const keyPoints = (n: number) => plural(n, "klíčový poznatek", "klíčové poznatky", "klíčových poznatků");
export const answers = (n: number) => plural(n, "odpověď", "odpovědi", "odpovědí");
/** "do úterý" — until the last day with new material (or "do zkoušky" once it has passed). */
export const until = (c: NewsContext) => (c.lastNewDay ? `do ${c.lastNewDay}` : "do zkoušky");
export const Until = (c: NewsContext) => (c.lastNewDay ? `Do ${c.lastNewDay}` : "Do zkoušky");
/**
 * Why new material stops before the exam day — so "do středy" never reads as a mistaken exam date: "Čtvrtek už patří
 * opakování před páteční zkouškou." Empty once the review days have started.
 */
export const whyUntil = (c: NewsContext) =>
  c.lastNewDay ? `${c.reviewDays.charAt(0).toUpperCase()}${c.reviewDays.slice(1)} už patří opakování před ${c.examAdj} zkouškou.` : "";

/**
 * Her "Jak na to do soboty" page (same as GUIDE_HREF in src/lib/guide.ts; literal here to avoid an import cycle). The
 * label is the invitation to open it — what she will find there.
 */
const GUIDE_LINK = { label: "Ukaž mi, co mi chybí", href: "/jak-na-to" };

export const NEWS: NewsItem[] = [
  // Suggestions from her answers up to the night before (pnpm analyze on a production backup, 2026-12-03).
  {
    id: "2026-12-03-tip-l1",
    date: "2026-12-03",
    learners: ["l1"],
    title: "Tip na čtvrtek",
    body: [
      "Čtvrtek je poslední den, kdy ti plán bude automaticky zadávat novou látku.",
      "Jestli chceš, otevři si před denním plánem na stránce [[Témata]] Lidské tělo, Minerální látky a Potraviny a u každého dej asi 15 minut [[Procvičit toto téma]] – podle tvých odpovědí tam máš největší mezery. Pak normálně jeď denní plán.",
      "V pátek už stačí jen denní plán – bude ti dávat opakování.",
      "Good job!",
    ].join("\n\n"),
    button: "Rozkaz!",
    altButton: "Starej se o sebe",
  },
  {
    id: "2026-12-03-tip-l2",
    date: "2026-12-03",
    learners: ["l2"],
    title: "Tip na čtvrtek",
    body: (c) =>
      [
        "Čtvrtek je poslední den, kdy ti plán bude automaticky zadávat zbývající novou látku.",
        c.keyLeft === 1
          ? "Ideálně nejdřív dokonči denní plán – je v něm tvůj poslední klíčový poznatek."
          : c.keyLeft
            ? `Ideálně nejdřív dokonči denní plán – jsou v něm tvoje poslední ${keyPoints(c.keyLeft)}.`
            : "Ideálně nejdřív dokonči denní plán.",
        "Jestli ti pak zbude čas, zkus na stránce [[Témata]] otevřít Minerální látky a pak Potraviny a dát každému asi 20 minut [[Procvičit toto téma]].",
        "Co se týče výpočtů: podle stránek zkoušky se BMR i energetická potřeba zkouší, ale vy s Luckou víte víc. Pokud to tak je, zkus je nepřeskakovat přes [[Nevím]] – vzorec je vždycky u příkladu.",
        "Good job!",
      ].join("\n\n"),
    button: "Rozkaz!",
    altButton: "Starej se o sebe",
  },
  {
    id: "2026-11-29-tempo",
    date: "2026-11-29",
    learners: ["l1"],
    title: (c) => `${Until(c)} to chce přidat`,
    body: (c) =>
      [
        c.keyLeft
          ? `Jedeš správně podle plánu, jen je toho zatím málo: chybí ti ještě **${keyPoints(c.keyLeft)}** a nové věci appka přidává jen ${until(c)}. ${whyUntil(c)}`.trim()
          : "Jedeš správně podle plánu a klíčové poznatky už máš všechny.",
        "Dojeď každý den celý plán, a když zbude chvilka, dej ještě [[Pokračovat dál]].",
        c.buddy
          ? `Jen pozor na [[Témata]]: ${c.buddy.label} přes ně projíždí celé kapitoly a celé oblasti jí pak chybí. Nové věci ber přes plán na [[Dnes]].`
          : "Jen pozor na [[Témata]]: kdo přes ně projíždí celé kapitoly, tomu pak chybí celé oblasti. Nové věci ber přes plán na [[Dnes]].",
        "Víc v odkazu dole 👇",
      ]
        .filter(Boolean)
        .join("\n\n"),
    button: "Jo, dobrý prosimtě",
    link: GUIDE_LINK,
  },
  {
    id: "2026-11-29-temata",
    date: "2026-11-29",
    learners: ["l2"],
    title: "Makáš za tři, ale ne úplně ideálně",
    body: [
      "Dančo, máš super progres, ale zdá se, že jedeš primárně přes stránku [[Témata]] skrz celé kapitoly.",
      "Appka a [[Plán na dnešek]] jsou postavený tak, aby tě co nejefektivněji připravily na zkoušku – ví, co ti jde a co ještě ne, a jak to dynamicky plánovat, abys pokryla všechno. Pokud ale projíždíš hlavně [[Témata]], nebude to fungovat správně – např. **tuky, bílkoviny a minerály** jsi skoro neviděla, písemka přitom chce aspoň půlku z každé oblasti.",
      "Ideálně ber nové věci přes [[Dnes]] → [[Pokračovat dál]], abys projela klíčové věci ze všech témat. Upravil jsem i algoritmus samotný, aby se zaměřil na ty klíčové věci.",
      "Přečti si případně prosím víc v odkazu dole 👇",
    ].join("\n\n"),
    button: "Jo, dobrý prosimtě",
    link: GUIDE_LINK,
  },
  {
    id: "2026-11-25-vzorce",
    date: "2026-11-25",
    title: "Vzorce už nemusíš drtit nazpaměť",
    body: "Ukážou se ti rovnou u každého výpočtu. Co ti jednou vyjde, se už znova neopakuje. A u modelových případů, které už umíš spočítat, máš čísla hotová – zbývá jen rozhodnout.",
    button: "Fuck yeah!",
  },
];

/** The notices meant for this learner. */
export const newsFor = (learner: LearnerId, news: NewsItem[] = NEWS) => news.filter((n) => !n.learners || n.learners.includes(learner));

/**
 * The notice to show: the newest not yet dismissed, announced after she started studying (`since` = her earliest
 * introduction, ISO). Nobody started yet → nothing. Pass `newsFor(learner)`.
 */
export function pendingNews(news: NewsItem[], seen: readonly string[], since: string | null): NewsItem | null {
  if (!since) return null;
  const started = since.slice(0, 10);
  return [...news].sort((a, b) => b.date.localeCompare(a.date)).find((n) => !seen.includes(n.id) && n.date >= started) ?? null;
}

/** When she started studying: her earliest introduction (ISO), or null before the first one. */
export function startedAt(states: Map<string, PointState>): string | null {
  let first: string | null = null;
  for (const st of states.values()) if (st.introducedAt && (!first || st.introducedAt < first)) first = st.introducedAt;
  return first;
}

/** Weekday names, Sunday first: genitive ("do středy"), nominative ("čtvrtek") and adjective ("páteční"). */
const WEEKDAY_GENITIVE = ["neděle", "pondělí", "úterý", "středy", "čtvrtka", "pátku", "soboty"];
const WEEKDAY_NOMINATIVE = ["neděle", "pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota"];
const WEEKDAY_ADJECTIVE = ["nedělní", "pondělní", "úterní", "středeční", "čtvrteční", "páteční", "sobotní"];

/** Her live numbers for notice texts. */
export function newsContext(input: {
  points: PointWithTopic[];
  states: Map<string, PointState>;
  answersByDay: Record<string, number>;
  buddy: Buddy | null;
  examDate: string;
  now: Date;
}): NewsContext {
  const { points, states, answersByDay, buddy, examDate, now } = input;
  const key = points.filter((p) => p.tier === "A");
  const today = dayKey(now);
  const newDays = Math.max(0, daysUntilExam(now, examDate) - REVIEW_DAYS);
  // New material runs until the day before the review days (planner: REVIEW_DAYS), which precede the exam day.
  const exam = new Date(`${examDate}T12:00:00Z`);
  const last = addDays(exam, -(REVIEW_DAYS + 1));
  const reviewDays = Array.from({ length: REVIEW_DAYS }, (_, k) => WEEKDAY_NOMINATIVE[addDays(exam, k - REVIEW_DAYS).getUTCDay()]);
  const week = Object.entries(answersByDay).reduce((n, [d, x]) => {
    const ago = dayDiff(d, today);
    return ago >= 0 && ago < 7 ? n + x : n;
  }, 0);
  return {
    keyLeft: key.filter((p) => !states.get(p.id)?.introducedAt).length,
    keyTotal: key.length,
    newDays,
    lastNewDay: newDays > 0 ? WEEKDAY_GENITIVE[last.getUTCDay()] : null,
    reviewDays: reviewDays.length > 1 ? `${reviewDays.slice(0, -1).join(", ")} a ${reviewDays.at(-1)}` : (reviewDays[0] ?? ""),
    examAdj: WEEKDAY_ADJECTIVE[exam.getUTCDay()],
    week,
    buddy: buddy && buddy.week !== undefined ? { label: buddy.label, week: buddy.week } : null,
  };
}
