/**
 * Study planner: decides WHAT to show next. Pure and deterministic.
 *
 * Priorities (docs/architecture.md):
 *  1. learning steps that are due (incl. first retrieval of a just-introduced point)
 *  2. due reviews (lowest retrievability first) interleaved with
 *  3. new points — chosen for breadth across official criteria (the written test asks three questions per criterion and
 *     needs two of them right in each), paced so all tier A/B points are introduced before the final review day(s)
 *     (REVIEW_DAYS). Written-test points, and among them the retake's focus areas, weigh more (priority.ts) — in
 *     what comes first and in which reviews fit a short day — without crowding out the rest.
 * Consecutive cards avoid the same topic when an alternative exists; confusable partners are introduced close together.
 * Topic practice introduces only the topic's key (tier A) points while any key point anywhere is still unmet — a whole
 * topic studied end to end (supplementary and extra points included) must not crowd out key points elsewhere.
 */
import { askedShare, isRetired, nothingToAsk } from "./calc";
import type { PointWithTopic, Exercise } from "@/content/schema";
import type { PointState } from "./types";
import { dayKey, daysUntilExam } from "./time";
import { computePriorities, type Priority } from "./priority";

export type SessionItem = { pointId: string; kind: "intro" | "exercise"; isNew: boolean };

export type PlannerInput = {
  now: Date;
  examDate: string | null;
  points: PointWithTopic[];
  states: Map<string, PointState>;
  /** Cards shown in the current session, oldest first. */
  session: SessionItem[];
  mode: { kind: "daily" } | { kind: "topic"; topicId: string };
  /** Learner chose "Pokračovat" after the daily goal. */
  beyondGoal: boolean;
  dailyMinutes: number;
  retrievability: (st: PointState, now: Date) => number;
  /** Observed minutes per exercise type (her own medians, when enough data); defaults otherwise. */
  timing?: Timing;
};

export type Timing = Partial<Record<Exercise["type"] | "intro", number>> & {
  /** Her observed success rate on reviews (0–1), when enough data: sets the expected relearning cost. */
  successRate?: number;
};

/**
 * Default minutes per card by exercise type — model ESTIMATES (reading, answering, feedback), replaced by her observed
 * medians once available. The planner's time budget is built from these, so they matter for honest daily targets.
 */
export const DEFAULT_TIMING: Required<Omit<Timing, "successRate">> = { intro: 0.6, choice: 0.5, reveal: 0.5, explain: 1.4, numeric: 1.3, case: 4 };

export type NextCard =
  | { kind: "intro"; pointId: string }
  | { kind: "exercise"; pointId: string; exerciseId: string; reason: "learning" | "review" | "new" | "practice" }
  /** wait = nothing is due right now, but a learning step / first retrieval becomes due later today (at nextAt). */
  | { kind: "done"; reason: "goal-reached" | "nothing-left" | "wait"; nextAt?: string };

export type DailyPlan = {
  daysLeft: number | null;
  /** Due reviews selected for today's goal (still to do). */
  dueReviews: number;
  /** Due reviews that do not fit today's time budget — postponed (still available via "continue"). */
  deferredReviews: number;
  /** Ids of the selected due reviews (the planner shows only these in the daily flow). */
  selectedReviewIds: string[];
  /** First retrievals and learning steps due NOW. */
  learningDue: number;
  /** Learning steps / first retrievals scheduled for later today (not part of "now"). */
  laterToday: number;
  /** When the earliest of those becomes due (ISO), if any. */
  nextLaterAt: string | null;
  newTarget: number;
  newToday: number;
  remainingNew: number;
  /** Estimated minutes of today's plan already done (reviews answered + new points introduced), for progress. */
  doneMinutes: number;
  estimatedMinutes: number;
  goalReached: boolean;
};

/** After this many failures on one study day a point rests until tomorrow (no same-day relearning loops). */
export const MAX_FAILS_PER_DAY = 2;
const restingToday = (st: PointState | undefined, today: string) => !!st && st.failDay === today && (st.failsThatDay ?? 0) >= MAX_FAILS_PER_DAY;

/** First retrieval after an intro: at least this many other cards AND this much time in between. */
export const INTRO_GAP = 3;
export const FIRST_RETRIEVAL_DELAY_MS = 2 * 60_000;
/**
 * Deliberate extra practice (topic practice, pre-exam sweep) never touches points still in a learning step and
 * never repeats a point answered within this window — scheduled spacing is not short-circuited.
 */
export const PRACTICE_MIN_GAP_MS = 60 * 60_000;
const TIER_WEIGHT = { A: 1, B: 0.4, C: 0 } as const;
const CONTRAST_BONUS = 1.2;

const isIntroduced = (st: PointState | undefined) => !!st?.introducedAt;
/** Has a question that is ever asked (not only a calculation, calc.ts): only such points are scheduled. */
const askable = (p: PointWithTopic) => !nothingToAsk(p.exercises);

/** Some key (tier A) point has not been met yet — topic practice then introduces key points only. */
export const keyPointsMissing = (points: PointWithTopic[], states: Map<string, PointState>) =>
  points.some((p) => p.tier === "A" && askable(p) && !isIntroduced(states.get(p.id)));

/**
 * Points of a topic that topic practice holds back for now: not yet met and not key, while key points elsewhere are
 * still missing (they come once every key point has been met). Empty otherwise.
 */
export function heldBackInTopic(points: PointWithTopic[], states: Map<string, PointState>, topicId: string): PointWithTopic[] {
  if (!keyPointsMissing(points, states)) return [];
  return points.filter((p) => p.topicId === topicId && p.tier !== "A" && askable(p) && !isIntroduced(states.get(p.id)));
}

/**
 * Ask-first policy for NEW points: facts and comparisons start with a question ("Nevím" is fine; the explanation
 * follows the attempt) — she attended the lectures, and a retrieval attempt with feedback beats re-reading.
 * Concepts, procedures/calculations and client cases start with the explanation (worked example first).
 */
export const asksFirst = (p: PointWithTopic) => (p.kind === "fact" || p.kind === "comparison") && !p.exercises.some((e) => e.type === "case");

const priorityCache = new WeakMap<PointWithTopic[], Map<string, Priority>>();
/** Priorities depend only on the content, so compute once per points array. */
function prioritiesFor(points: PointWithTopic[]): Map<string, Priority> {
  let m = priorityCache.get(points);
  if (!m) priorityCache.set(points, (m = computePriorities(points)));
  return m;
}
const minutesFor = (t: Timing | undefined, k: keyof typeof DEFAULT_TIMING) => t?.[k] ?? DEFAULT_TIMING[k];
/** Minutes for one exercise: a case only for its decisions (its calculations come worked out). */
const exerciseMinutes = (ex: Exercise, t: Timing | undefined) => {
  const m = minutesFor(t, ex.type);
  return ex.type === "case" ? Math.max(1, m * askedShare(ex)) : m;
};
/** Minutes for one retrieval of a point (the exercise the rotation would pick). */
const cardMinutes = (p: PointWithTopic, st: PointState | undefined, t: Timing | undefined) => exerciseMinutes(pickExercise(p, st), t);
/** Expected share of retrievals that fail and cost an extra relearning retrieval the same day (model assumption). */
const RELEARN_NEW = 0.25;
const RELEARN_ASK_FIRST = 0.5;
/**
 * The last study days before the exam bring no new material (except key points still missing, when time allows) —
 * only review and the weakest points. Everything that shows "new material until …" derives from this. 1 since
 * 2026-11-29 (was 2): simulated, a second review day bought ~1 key point of exam-day recall and cost ~15–25
 * supplementary ones; for the Saturday exam new material runs until Thursday, Friday is for review.
 */
export const REVIEW_DAYS: number = 1;
/**
 * While new material remains (and outside the final review days), this share of the daily minutes is reserved for it;
 * due reviews fill the rest, best value per minute first. Without it, accumulating reviews crowd out coverage.
 */
export const NEW_SHARE = 0.4;
/** Expected minutes for a due review incl. the relearning step a lapse adds: card × (1 + P(fail)), P(fail) ≈ 1 − R. */
const reviewMinutes = (p: PointWithTopic, st: PointState | undefined, t: Timing | undefined, r: number) =>
  cardMinutes(p, st, t) * (2 - Math.min(r, t?.successRate ?? 1));
/** Expected minutes a new point costs today. */
const newMinutes = (p: PointWithTopic, t: Timing | undefined) => {
  // Expected extra relearning: her observed failure rate when known; otherwise a model default (an ask-first question
  // on unseen material fails more often than a retrieval right after an explanation).
  const relearn = t?.successRate !== undefined ? 1 - t.successRate : asksFirst(p) ? RELEARN_ASK_FIRST : RELEARN_NEW;
  // Explanation (unless ask-first) + first retrieval (recognition preferred) + the next retrieval (production preferred),
  // each with expected relearning. Strictly the next retrieval often falls on the next day; counting it here is a
  // deliberate, empirically closer approximation of the same-day relearning chains (simulation: mean daily minutes ≈
  // plan, ±30 % day to day). Her observed timing / success rate replace the defaults once available.
  const first = pickExercise(p, undefined);
  const afterFirst = { answers: 1, lastExerciseId: first.id, exerciseCounts: { [first.id]: 1 } } as unknown as PointState;
  const cards = exerciseMinutes(first, t) + exerciseMinutes(pickExercise(p, afterFirst), t);
  return (asksFirst(p) ? 0 : minutesFor(t, "intro")) + cards * (1 + relearn);
};

function eligibleForDaily(p: PointWithTopic) {
  return p.tier !== "C" && askable(p);
}

/** Daily goal: due reviews + paced number of new points. */
export function dailyPlan(
  input: Omit<PlannerInput, "session" | "mode" | "beyondGoal" | "retrievability"> & Partial<Pick<PlannerInput, "retrievability">>,
): DailyPlan {
  const { now, examDate, points, states, dailyMinutes, timing } = input;
  const prio = prioritiesFor(points);
  const due: { id: string; minutes: number; value: number }[] = [];
  let doneReviewMinutes = 0;
  let learningMinutes = 0;
  const today = dayKey(now);
  let learningDue = 0;
  let laterToday = 0;
  const remainingNewList: { cost: number; factor: number; tier: string }[] = [];
  let nextLater: number | null = null;
  let newToday = 0;
  let remainingA = 0;
  let remainingB = 0;
  for (const p of points) {
    const st = states.get(p.id);
    const introducedToday = !!st?.introducedAt && dayKey(st.introducedAt) === today;
    // Tier C (only ever introduced from Témata) does not use up the daily target of new A/B points; a point with
    // nothing to ask (only a calculation) is not scheduled at all.
    if (!eligibleForDaily(p)) continue;
    if (introducedToday) newToday++;
    if (!isIntroduced(st)) {
      if (p.tier === "A") remainingA++;
      else remainingB++;
      remainingNewList.push({ cost: newMinutes(p, timing), factor: prio.get(p.id)?.factor ?? 1, tier: p.tier });
      continue;
    }
    // Any earlier-learned point already answered today used review time — whatever its state now (a failed review
    // sits in relearning). Counting it keeps today's new target stable while she works through the day.
    const answeredToday = !introducedToday && !!st?.lastAnsweredAt && dayKey(st.lastAnsweredAt) === today;
    if (answeredToday) doneReviewMinutes += cardMinutes(p, st, timing);
    const shortStep = st?.card && (st.card.scheduleStatus === "learning" || st.card.scheduleStatus === "relearning");
    if (restingToday(st, today)) continue; // failed twice today: back tomorrow, not part of today's plan
    if (!st?.card || (shortStep && dayKey(st.card.dueAt) <= today)) {
      const dueAt = st?.card ? Date.parse(st.card.dueAt) : Date.parse(st!.introducedAt!) + FIRST_RETRIEVAL_DELAY_MS;
      if (dueAt <= now.getTime()) learningDue++;
      else {
        laterToday++;
        if (nextLater === null || dueAt < nextLater) nextLater = dueAt;
      }
      // Learning steps of points introduced today are already part of their new-point cost.
      if (!introducedToday) learningMinutes += cardMinutes(p, st, timing);
      continue;
    }
    if (introducedToday) continue;
    if (dayKey(st.card.dueAt) <= today) {
      const r = input.retrievability ? input.retrievability(st, now) : 0.9;
      const minutes = reviewMinutes(p, st, timing, r);
      // Value per minute: how much is at stake (priority × chance it is forgotten) for the time it costs.
      due.push({ id: p.id, minutes, value: ((prio.get(p.id)?.factor ?? 1) * (TIER_WEIGHT[p.tier] || 0.1) * (1.05 - r)) / minutes });
    }
  }
  const daysLeft = examDate ? daysUntilExam(now, examDate) : null;
  const remainingNew = remainingA + remainingB;
  // Pace against the remaining study days, reserving the last REVIEW_DAYS days for review only.
  let paceTarget: number;
  if (daysLeft === null) paceTarget = Math.ceil((remainingNew + newToday) / 14);
  else if (daysLeft > REVIEW_DAYS) paceTarget = Math.ceil((remainingNew + newToday) / (daysLeft - REVIEW_DAYS));
  else paceTarget = newToday + remainingA; // final days: only tier A still missing
  // Reviews: select the most valuable per minute until the review budget is used. Minutes of reviews already done
  // today count against it, so the selection (and the new target) stay stable while she works through the day.
  // A day with a tiny budget still gets one review — but only before she starts: once reviews are done, a spent budget
  // means the reviews part of the goal is reached (otherwise "one more" is picked after each answer until none is due).
  const reserveForNew = remainingNew > 0 && (daysLeft === null || daysLeft > REVIEW_DAYS);
  const reviewBudget = dailyMinutes * (reserveForNew ? 1 - NEW_SHARE : 1);
  let left = reviewBudget - doneReviewMinutes;
  const selected: typeof due = [];
  for (const d of [...due].sort((a, b) => b.value - a.value)) {
    if (d.minutes <= left || (selected.length === 0 && doneReviewMinutes === 0)) {
      selected.push(d);
      left -= d.minutes;
    }
  }
  const selectedMinutes = selected.reduce((n, d) => n + d.minutes, 0);
  // New points get what remains of the day (≥ the reserved share while new material remains).
  // Whole-day number of new points from minutes that stay constant during the day (done + selected reviews):
  // walk the remaining new points in the order the planner prefers them (tier, then priority) and add up their
  // individual costs — a case costs far more than a flashcard, and the high-priority ones come first.
  const newMinutesForDay = Math.max(0, dailyMinutes - doneReviewMinutes - selectedMinutes - learningMinutes);
  const ordered = [...remainingNewList].sort((a, b) => b.factor * (TIER_WEIGHT[b.tier as "A"] || 0.1) - a.factor * (TIER_WEIGHT[a.tier as "A"] || 0.1));
  // Points already introduced today are paid for by the same daily minutes: start from what they cost on average.
  const avgCost = ordered.length ? ordered.reduce((n, x) => n + x.cost, 0) / ordered.length : 1;
  let budgetLeft = newMinutesForDay - newToday * avgCost;
  let fit = newToday;
  for (const x of ordered) {
    if (x.cost > budgetLeft) break;
    budgetLeft -= x.cost;
    fit++;
  }
  const budgetTarget = fit;
  const perNew = avgCost;
  const newTarget = Math.max(0, Math.min(paceTarget, Math.max(budgetTarget, newToday)));
  const estimatedMinutes = Math.round(selectedMinutes + learningMinutes + Math.max(0, newTarget - newToday) * perNew);
  const dueReviews = selected.length;
  return {
    daysLeft,
    dueReviews,
    deferredReviews: due.length - selected.length,
    selectedReviewIds: selected.map((d) => d.id),
    learningDue,
    laterToday,
    nextLaterAt: nextLater === null ? null : new Date(nextLater).toISOString(),
    newTarget,
    newToday,
    remainingNew,
    doneMinutes: Math.round(doneReviewMinutes + newToday * perNew),
    estimatedMinutes,
    goalReached: dueReviews === 0 && learningDue === 0 && newToday >= newTarget,
  };
}

export function nextCard(input: PlannerInput): NextCard {
  const { now, points, states, session, mode } = input;
  const today = dayKey(now);
  const inScope = mode.kind === "topic" ? points.filter((p) => p.topicId === mode.topicId && askable(p)) : points.filter(eligibleForDaily);
  const byId = new Map(points.map((p) => [p.id, p]));
  const last = session.at(-1);
  const lastTopic = last ? byId.get(last.pointId)?.topicId : undefined;
  const introIndex = new Map<string, number>();
  session.forEach((s, i) => s.kind === "intro" && introIndex.set(s.pointId, i));

  // ---- classify introduced points ----
  type Cand = { p: PointWithTopic; st: PointState; due: number };
  const learningReady: Cand[] = []; // short step due now, or first retrieval after the intro gap and delay
  const learningSoon: Cand[] = []; // first retrieval whose delay has passed but with < INTRO_GAP cards in between
  const learningPending: Cand[] = []; // due later today / intro too recent
  const reviews: Cand[] = [];
  for (const p of inScope) {
    const st = states.get(p.id);
    if (!st?.introducedAt) continue;
    if (restingToday(st, today)) continue;
    if (!st.card) {
      const idx = introIndex.get(p.id);
      const due = Date.parse(st.introducedAt) + FIRST_RETRIEVAL_DELAY_MS;
      const gapOk = idx === undefined || session.length - 1 - idx >= INTRO_GAP;
      // Time is the spacing rule; the card gap only orders (interleaving) — never a reason to wait forever.
      (due > now.getTime() ? learningPending : gapOk ? learningReady : learningSoon).push({ p, st, due });
      continue;
    }
    if (dayKey(st.card.dueAt) > today) continue;
    const due = Date.parse(st.card.dueAt);
    const shortStep = st.card.scheduleStatus === "learning" || st.card.scheduleStatus === "relearning";
    if (!shortStep) reviews.push({ p, st, due });
    else (due <= now.getTime() ? learningReady : learningPending).push({ p, st, due });
  }
  const earliest = (xs: Cand[]) => [...xs].sort((a, b) => a.due - b.due)[0];
  const notJustShown = (xs: Cand[]) => xs.filter((c) => c.p.id !== last?.pointId);

  // ---- 1. learning steps ----
  // Ready = genuinely due (time-based), so the last card may repeat if it is the only one; otherwise prefer variety.
  const learnPool = notJustShown(learningReady).length ? notJustShown(learningReady) : learningReady;
  if (learnPool.length) {
    const c = earliest(learnPool);
    return exerciseCard(c.p, c.st, "learning");
  }

  // ---- 2./3. reviews interleaved with new points ----
  const plan = dailyPlan(input);
  // In the final review days "continue" means the sweep below, not more new material.
  const finalDays = plan.daysLeft !== null && plan.daysLeft <= REVIEW_DAYS;
  const newAllowed = mode.kind === "topic" || (input.beyondGoal && !finalDays) || plan.newToday < plan.newTarget;
  // Topic practice: key points first — supplementary and extra points of the topic wait until every key point is met.
  const keyOnly = mode.kind === "topic" && keyPointsMissing(input.points, states);
  const newCand = newAllowed ? pickNew(inScope, states, lastTopic, mode.kind === "topic", prioritiesFor(input.points), keyOnly) : null;
  // Daily flow: only the reviews selected for today's budget; "continue" and topic practice may take all due ones.
  const selectedIds = new Set(plan.selectedReviewIds);
  const reviewPool = mode.kind === "daily" && !input.beyondGoal ? reviews.filter((c) => selectedIds.has(c.p.id)) : reviews;
  const sortedReviews = notJustShown(reviewPool).sort(
    (a, b) => input.retrievability(a.st, now) - input.retrievability(b.st, now) || a.due - b.due,
  );
  const reviewPick = sortedReviews.find((c) => c.p.topicId !== lastTopic) ?? sortedReviews[0];

  if (reviewPick && newCand) {
    // Roughly one new point per k reviews, k = due reviews / new points still planned today.
    const newRemaining = Math.max(1, plan.newTarget - plan.newToday);
    const k = Math.max(1, Math.round(reviewPool.length / newRemaining));
    return cardsSinceLastNew(session) >= k ? introduceCard(newCand) : exerciseCard(reviewPick.p, reviewPick.st, "review");
  }
  if (reviewPick) return exerciseCard(reviewPick.p, reviewPick.st, "review");
  if (newCand) return introduceCard(newCand);

  // ---- 4. deliberate extra practice (only on request: topic practice / "continue" after the goal) ----
  // Never a point in a learning step (its next retrieval is scheduled) nor one answered within the last hour.
  if (mode.kind === "topic") {
    const practice = practiceCandidates(inScope, states, now).sort(
      (a, b) => input.retrievability(a.st, now) - input.retrievability(b.st, now),
    );
    if (practice.length) return exerciseCard(practice[0].p, practice[0].st, "practice");
  } else if (input.beyondGoal) {
    const sweep = sweepPick(input, inScope, states);
    if (sweep) return exerciseCard(sweep.p, sweep.st, "practice");
  }

  if (learningSoon.length) {
    const c = earliest(learningSoon);
    return exerciseCard(c.p, c.st, "learning");
  }

  // ---- 5. natural stopping point; say when the next scheduled step is due if that is still today ----
  if (learningPending.length) return { kind: "done", reason: "wait", nextAt: new Date(earliest(learningPending).due).toISOString() };
  if (mode.kind === "topic") return { kind: "done", reason: "nothing-left" };
  return { kind: "done", reason: plan.remainingNew === 0 && !anyIntroduced(inScope, states) ? "nothing-left" : "goal-reached" };
}

/** Points eligible for deliberate extra practice: past their learning steps, not answered within PRACTICE_MIN_GAP_MS. */
function practiceCandidates(inScope: PointWithTopic[], states: Map<string, PointState>, now: Date) {
  return inScope
    .map((p) => ({ p, st: states.get(p.id) }))
    .filter(
      (x): x is { p: PointWithTopic; st: PointState } =>
        !!x.st?.card &&
        askable(x.p) &&
        x.st.card.scheduleStatus === "review" &&
        (!x.st.lastAnsweredAt || now.getTime() - Date.parse(x.st.lastAnsweredAt) >= PRACTICE_MIN_GAP_MS),
    );
}

const anyIntroduced = (ps: PointWithTopic[], states: Map<string, PointState>) => ps.some((p) => states.get(p.id)?.card);

/** Exam morning (Prague), for "how well will this be remembered at the exam". */
export const examMoment = (examDate: string) => new Date(`${examDate}T08:00:00+01:00`);

/**
 * Pre-exam sweep (after the daily goal, on request): the practice-eligible points with the LOWEST predicted recall
 * at the exam; at similar recall tier A before B, and written-test points before the rest (by 0.1 — the written
 * test comes first and gates the other parts).
 */
export function sweepPick(input: PlannerInput, inScope: PointWithTopic[], states: Map<string, PointState>) {
  const at = input.examDate ? examMoment(input.examDate) : input.now;
  const target = at > input.now ? at : input.now;
  return practiceCandidates(inScope, states, input.now)
    .map((x) => ({ ...x, key: input.retrievability(x.st, target) + (x.p.tier === "A" ? 0 : 0.05) + (x.p.written ? 0 : 0.1) }))
    .sort((a, b) => a.key - b.key)[0];
}

function cardsSinceLastNew(session: SessionItem[]): number {
  for (let i = session.length - 1, n = 0; i >= 0; i--, n++) if (session[i].isNew) return n;
  return Number.POSITIVE_INFINITY;
}

/**
 * Choose the next new point. Score = tier weight × (0.5 + uncovered fraction of the point's primary criterion)
 * × contrast bonus × priority factor (src/engine/priority.ts: safety, model case, foundation). Prerequisites inherit
 * the score of what they unlock; authored order breaks ties.
 * The uncovered fraction of a key (A) point counts key points only; of an extra (B/C) point, all key and extra points of
 * the criterion — once a criterion's key points are met, its extra points still come first where the criterion is
 * thinnest (the written test needs ≥ 50 % in every criterion), not in chapter order.
 * `keyOnly`: only key (tier A) points and the not-yet-met points they build on are candidates.
 */
export function pickNew(
  inScope: PointWithTopic[],
  states: Map<string, PointState>,
  lastTopic: string | undefined,
  includeAllTiers: boolean,
  priorities?: Map<string, Priority>,
  keyOnly = false,
): PointWithTopic | null {
  const introducedIds = new Set([...states.values()].filter((s) => s.introducedAt).map((s) => s.pointId));
  // Coverage per criterion: among key points (for key points) and among key + extra points (for the others).
  const total = new Map<string, number>();
  const covered = new Map<string, number>();
  const totalAll = new Map<string, number>();
  const coveredAll = new Map<string, number>();
  for (const p of inScope) {
    if (p.tier === "C") continue;
    const c = p.criteria[0];
    const known = introducedIds.has(p.id);
    totalAll.set(c, (totalAll.get(c) ?? 0) + 1);
    if (known) coveredAll.set(c, (coveredAll.get(c) ?? 0) + 1);
    if (p.tier !== "A") continue;
    total.set(c, (total.get(c) ?? 0) + 1);
    if (known) covered.set(c, (covered.get(c) ?? 0) + 1);
  }
  // Frontier: every not-introduced point whose prerequisites are introduced. (Only the first point per topic would
  // hide whole criteria that sit later in a long topic — simulation showed 2a/2c/4c never reached.) Authored order
  // survives as the tie-break, so within one criterion points still come in topic order.
  const inScopeIds = new Set(inScope.map((q) => q.id));
  const frontier: PointWithTopic[] = [];
  for (const p of inScope) {
    if (introducedIds.has(p.id)) continue;
    if (!includeAllTiers && p.tier === "C") continue;
    if (p.prereqs.every((r) => introducedIds.has(r) || !inScopeIds.has(r))) frontier.push(p);
  }
  if (!frontier.length) return null;
  // Contrast learning: a point whose confusable partner is already known is introduced a bit sooner.
  const partners = confusablePartners(inScope);
  const score = (p: PointWithTopic) => {
    const c = p.criteria[0];
    const key = p.tier === "A";
    const t = (key ? total : totalAll).get(c) ?? 0;
    const uncovered = t ? 1 - ((key ? covered : coveredAll).get(c) ?? 0) / t : 0.5;
    const contrast = [...(partners.get(p.id) ?? [])].some((q) => introducedIds.has(q)) ? CONTRAST_BONUS : 1;
    return (TIER_WEIGHT[p.tier] || 0.1) * (0.5 + uncovered) * contrast * (priorities?.get(p.id)?.factor ?? 1);
  };
  // A prerequisite inherits the priority of the points it unlocks (a tier-B "map of the digestive tract" must not
  // hold back the tier-A digestion points behind it).
  const byId = new Map(inScope.map((q) => [q.id, q]));
  const effective = new Map<string, number>();
  const boost = (id: string, s: number, depth: number) => {
    if (depth > 10 || introducedIds.has(id) || (effective.get(id) ?? -1) >= s) return;
    effective.set(id, s);
    for (const r of byId.get(id)?.prereqs ?? []) boost(r, s, depth + 1);
  };
  for (const p of inScope) {
    if (introducedIds.has(p.id) || (!includeAllTiers && p.tier === "C")) continue;
    if (keyOnly && p.tier !== "A") continue; // only key points (and, through boost, what they build on) take part
    boost(p.id, score(p), 0);
  }
  const ranked = frontier
    .filter((p) => !keyOnly || effective.has(p.id))
    .map((p, i) => ({ p, s: effective.get(p.id) ?? score(p), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i);
  if (!ranked.length) return null;
  const best = ranked[0];
  if (best.p.topicId === lastTopic) {
    const alt = ranked.find((r) => r.p.topicId !== lastTopic && r.s >= best.s * 0.9);
    if (alt) return alt.p;
  }
  return best.p;
}

/** Symmetric confusable relation (authors may list a pair in one direction only). */
export function confusablePartners(points: PointWithTopic[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    if (!m.has(a)) m.set(a, new Set());
    m.get(a)!.add(b);
  };
  for (const p of points) {
    for (const q of p.confusableWith) {
      add(p.id, q);
      add(q, p.id);
    }
  }
  return m;
}

/** First contact with a new point: a question (ask-first kinds) or the explanation card. */
function introduceCard(p: PointWithTopic): NextCard {
  return asksFirst(p) ? exerciseCard(p, undefined, "new") : { kind: "intro", pointId: p.id };
}

type Reason = "learning" | "review" | "new" | "practice";
function exerciseCard(p: PointWithTopic, st: PointState | undefined, reason: Reason): NextCard {
  return { kind: "exercise", pointId: p.id, exerciseId: pickExercise(p, st).id, reason };
}

/** The written test's format: one question, exactly one right answer among the options. */
export const testFormat = (e: Exercise) => e.type === "choice" && !e.multiple;
/** Only the very first retrieval prefers recognition; after that, production (recall, explanation). */
const EARLY_FORMS: Exercise["type"][] = ["choice", "reveal", "case", "explain", "numeric"];
const LATER_FORMS: Exercise["type"][] = ["case", "explain", "reveal", "choice", "numeric"];

/**
 * Rotate exercise variants: least-used first, never the same one twice in a row when there is a choice; calculations
 * are never asked (calc.ts). Written-test points lean towards the test's format: a single-answer multiple choice
 * counts as used half as much as any other form, so it comes about twice as often, with recall and explanation
 * questions in between; at a tie it goes first.
 */
export function pickExercise(p: Pick<PointWithTopic, "exercises" | "written">, st: PointState | undefined): Exercise {
  const open = p.exercises.filter((e) => !isRetired(e));
  const exercises = open.length ? open : p.exercises;
  if (exercises.length === 1) return exercises[0];
  const forms = !st || st.answers < 1 ? EARLY_FORMS : LATER_FORMS;
  const examLike = (e: Exercise) => !!p.written && testFormat(e);
  const load = (e: Exercise) => (st?.exerciseCounts[e.id] ?? 0) * (p.written && !testFormat(e) ? 2 : 1);
  const rank = (e: Exercise) => (examLike(e) ? -1 : forms.indexOf(e.type));
  const candidates = exercises.filter((e) => e.id !== st?.lastExerciseId);
  return [...candidates].sort((a, b) => load(a) - load(b) || rank(a) - rank(b))[0];
}
