/**
 * The narwhal's mood on Dnes, from how she is doing (pure: pass `now`). Only ever cheerful: it waits, works along,
 * rejoices or sleeps — it never sulks over a missed day.
 */
import { dayKey } from "@/engine/time";

/**
 * waiting: she hasn't answered anything today · busy: she is in the middle of today's plan (at night too) ·
 * happy: today's plan is done · sleepy: night in Prague (22:00–06:00), unless she is in the middle of the plan.
 */
export type NarwhalAmbient = "waiting" | "busy" | "happy" | "sleepy";
/** Once, on arriving at Dnes: the finished plan, coming back after two days without studying (or the first time), exam day. */
export type NarwhalMoment = "celebrate" | "greet" | "cheer";
export type NarwhalMood = { ambient: NarwhalAmbient; moment: NarwhalMoment | null; streak: number };

const NIGHT_FROM = 22;
const NIGHT_UNTIL = 6;

const pragueHour = (at: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Prague" }).format(at));

/** The study day before ("YYYY-MM-DD"). */
const dayBefore = (key: string) => new Date(Date.parse(`${key}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10);

/** Study days in a row with answers, up to today — or up to yesterday while she hasn't answered today. */
export function studyStreak(answersByDay: Record<string, number>, now: Date): number {
  let day = dayKey(now);
  if (!(answersByDay[day] > 0)) day = dayBefore(day);
  let streak = 0;
  for (; answersByDay[day] > 0; day = dayBefore(day)) streak++;
  return streak;
}

export function narwhalMood(input: {
  now: Date;
  /** Answers given today. */
  todayCards: number;
  /** Answers per study day, the last 14 days (the store's answersByDay). */
  answersByDay: Record<string, number>;
  goalReached: boolean;
  examDay: boolean;
}): NarwhalMood {
  const { now, todayCards, answersByDay, goalReached, examDay } = input;
  const started = todayCards > 0;
  const done = started && goalReached;
  const hour = pragueHour(now);
  const night = hour >= NIGHT_FROM || hour < NIGHT_UNTIL;
  const ambient: NarwhalAmbient = started && !goalReached ? "busy" : night ? "sleepy" : done ? "happy" : "waiting";

  const yesterday = dayBefore(dayKey(now));
  const away = !started && !(answersByDay[yesterday] > 0) && !(answersByDay[dayBefore(yesterday)] > 0);
  const moment: NarwhalMoment | null = examDay ? "cheer" : done ? "celebrate" : away ? "greet" : null;

  return { ambient, moment, streak: studyStreak(answersByDay, now) };
}

/** How often it greets her lying on its back, playing dead, when she opens the app. */
export const PLAY_DEAD_CHANCE = 0.25;

/**
 * Opening the app (`roll`: a random number in [0, 1)), now and then it plays dead — not while it sleeps, nor when there is
 * a finished plan to celebrate or an exam to cheer on.
 */
export function playsDead(mood: NarwhalMood, roll: number): boolean {
  return roll < PLAY_DEAD_CHANCE && mood.ambient !== "sleepy" && mood.moment !== "celebrate" && mood.moment !== "cheer";
}
