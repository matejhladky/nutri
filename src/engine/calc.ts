/**
 * Calculations without drill. Formulas are always shown with the question (formulaText), so nothing here is about
 * memorising them — only about not making her calculate the same thing over and over:
 *  - Client cases never ask a calculation: every calculation step comes worked out ("given", not graded) and only the
 *    decisions are asked. The cases are there for judgement; the methods are practised in their own questions.
 *  - A calculation TYPE (formula + unit: BMR Mifflin in kcal, protein in g per kg, …) counts as mastered once she has
 *    got it right ONCE, anywhere (a standalone question, or a case step answered before cases stopped asking them),
 *    with or without Nápověda. Standalone questions of a mastered type stop being asked while the point has other
 *    questions; a point with nothing but mastered calculations has nothing left to ask.
 * Which types she got right is recorded with each answer (`StudyEvent.calcDone`, derived from the saved response by
 * `calcDoneIn`) and collected per point in `PointState.calcDone`; `masteredCalcs` unions them over all points.
 * Pure: shared by the planner, the study screen, the server's replay and the tests.
 */
import type { CaseExercise, Exercise } from "@/content/schema";
import { instantiateCase } from "@/content/formulas";
import { evaluate, evaluateCaseStep } from "./evaluate";
import type { CaseStepResponse, Evaluation, PointState, Response } from "./types";

export const isSolved = (st: PointState | undefined, exerciseId: string) => (st?.solved?.[exerciseId] ?? 0) >= 1;

/** Calculation types she has got right at least once (from every point's state). */
export type Mastered = ReadonlySet<string>;
export const NONE_MASTERED: Mastered = new Set();

/** The calculation type of a numeric exercise or case step: "bmr-mifflin|kcal", "per-kg|g" (protein), "per-kg|ml" (fluids). */
export const calcKey = (x: { formula: string; unit: string }) => `${x.formula}|${x.unit}`;

/** Union of the calculation types she got right, over all her points. */
export function masteredCalcs(states: Iterable<PointState | undefined> | Map<string, PointState>): Set<string> {
  const out = new Set<string>();
  for (const st of states instanceof Map ? states.values() : states) for (const k of st?.calcDone ?? []) out.add(k);
  return out;
}

/**
 * Calculation types answered right in this answer (value within tolerance; a hint does not matter). Steps shown
 * worked out ("given") don't count — she did not calculate them. Empty for anything that is not a calculation.
 */
export function calcDoneIn(ex: Exercise, res: Response): string[] {
  if (ex.type === "numeric" && res.type === "numeric") {
    return evaluate(ex, res).outcome === "correct" ? [calcKey(ex)] : [];
  }
  if (ex.type === "case" && res.type === "case") {
    const inst = instantiateCase(ex, res.seed);
    const out = new Set<string>();
    ex.steps.forEach((step, i) => {
      const r = res.steps[i];
      if (step.type !== "numeric" || r?.type !== "numeric") return;
      // correct, or "partial" = right value with the hint
      const o = evaluateCaseStep(step, inst.steps[i], r);
      if (o === "correct" || o === "partial") out.add(calcKey(step));
    });
    return [...out];
  }
  return [];
}

/** Case steps shown worked out instead of asked: every calculation. */
export const givenSteps = (ex: CaseExercise): boolean[] => ex.steps.map((s) => s.type === "numeric");

/** Share of a case's steps that are asked (its time relative to a full run): the decisions. */
export const askedShare = (ex: CaseExercise) => ex.steps.filter((s) => s.type !== "numeric").length / ex.steps.length;

/**
 * Nothing left to practise in this exercise: a calculation solved before or of a mastered type, or a case with
 * nothing but calculations (none in the bank — a content test keeps it so).
 */
export function isRetired(ex: Exercise, st: PointState | undefined, mastered: Mastered): boolean {
  if (ex.type === "numeric") return isSolved(st, ex.id) || mastered.has(calcKey(ex));
  if (ex.type === "case") return givenSteps(ex).every(Boolean);
  return false;
}

/** A point whose every exercise is retired (only a mastered calculation): it is not scheduled any more. */
export const nothingToAsk = (exercises: Exercise[], st: PointState | undefined, mastered: Mastered) =>
  exercises.length > 0 && exercises.every((e) => isRetired(e, st, mastered));

/** Whether this case answer had every calculation step answered (not given) and correct. */
export function caseCalcOk(ex: Exercise, steps: CaseStepResponse[], evaluation: Evaluation): boolean {
  if (ex.type !== "case") return false;
  const calc = ex.steps.flatMap((s, i) => (s.type === "numeric" ? [i] : []));
  return calc.length > 0 && calc.every((i) => steps[i]?.type === "numeric" && evaluation.stepOutcomes?.[i] === "correct");
}

