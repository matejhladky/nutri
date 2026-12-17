/**
 * Calculations are not asked any more (since 2026-12-17, the January retake). The written test that gates the exam is
 * single-answer multiple choice, and calculating was what she complained about most (R10, R14); her owner asked to
 * drop it. What stays:
 *  - Client cases show every calculation worked out ("given", not graded) and ask only the decisions.
 *  - The method in words ("Vysvětli, jak spočítáš…") and the facts behind a formula, in their own questions.
 *  - Standalone calculations stay in the content (stable ids) but are never picked; a point with nothing else
 *    (Harris-Benedict) is never scheduled.
 * Answers saved while calculations were asked keep what she got right (`StudyEvent.calcDone`, derived from the saved
 * response by `calcDoneIn`; `PointState.calcDone` / `solved`), so old event logs replay unchanged.
 * Pure: shared by the planner, the study screen, the server's replay and the tests.
 */
import type { CaseExercise, Exercise } from "@/content/schema";
import { instantiateCase } from "@/content/formulas";
import { evaluate, evaluateCaseStep } from "./evaluate";
import type { CaseStepResponse, Evaluation, Response } from "./types";

/** The calculation type of a numeric exercise or case step: "bmr-mifflin|kcal", "per-kg|g" (protein), "per-kg|ml" (fluids). */
export const calcKey = (x: { formula: string; unit: string }) => `${x.formula}|${x.unit}`;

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

/** Never asked: a calculation, or a case with nothing but calculations (none in the bank — a content test keeps it so). */
export function isRetired(ex: Exercise): boolean {
  if (ex.type === "numeric") return true;
  if (ex.type === "case") return givenSteps(ex).every(Boolean);
  return false;
}

/** A point with nothing to ask (only a calculation): never scheduled. */
export const nothingToAsk = (exercises: Exercise[]) => exercises.length > 0 && exercises.every(isRetired);

/** Whether this case answer had every calculation step answered (not given) and correct. */
export function caseCalcOk(ex: Exercise, steps: CaseStepResponse[], evaluation: Evaluation): boolean {
  if (ex.type !== "case") return false;
  const calc = ex.steps.flatMap((s, i) => (s.type === "numeric" ? [i] : []));
  return calc.length > 0 && calc.every((i) => steps[i]?.type === "numeric" && evaluation.stepOutcomes?.[i] === "correct");
}

