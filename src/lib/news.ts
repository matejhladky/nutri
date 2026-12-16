/**
 * "Novinka" notices on Dnes: after a bigger change, or a personal note. To announce one, add an entry to NEWS (stable
 * id, date). She sees the newest one she hasn't dismissed; dismissals live in her settings (`seenNews`), so they hold
 * on every device. If she only started after the date, she never sees it. Texts may use live numbers
 * (`NewsContext`), so they stay true on the day she reads them; `link` points to a page (e.g. a guide page,
 * src/lib/guide.ts). The notices of the December 2026 run are in git history (before 2026-12-16).
 */
import type { PointWithTopic } from "@/content/schema";
import type { PointState } from "@/engine/types";
import { addDays, dayDiff, dayKey, daysUntilExam } from "@/engine/time";
import { REVIEW_DAYS } from "@/engine/planner";
import { plural } from "./format";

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
};

/** Plain text, or text built from her live numbers. */
export type Text = string | ((c: NewsContext) => string);
export const text = (t: Text, c: NewsContext): string => (typeof t === "string" ? t : t(c));

export type NewsItem = {
  id: string;
  date: string;
  title: Text;
  body: Text;
  button: string;
  /** A second answer beside `button`; it closes the notice the same way. */
  altButton?: string;
  /** A link under the text, e.g. to her guide page (GUIDE_HREF in src/lib/guide.ts). */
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

/** Nothing to announce at the moment. */
export const NEWS: NewsItem[] = [];

/**
 * The notice to show: the newest not yet dismissed, announced after she started studying (`since` = her earliest
 * introduction, ISO). Nobody started yet → nothing.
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
  examDate: string;
  now: Date;
}): NewsContext {
  const { points, states, answersByDay, examDate, now } = input;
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
  };
}
