import { beforeAll, describe, expect, it } from "vitest";
import { CaseExercise, type Exercise, type PointWithTopic } from "@/content/schema";
import { content } from "@/lib/content";
import { askedShare, calcDoneIn, calcKey, caseCalcOk, givenSteps, isSolved, masteredCalcs, NONE_MASTERED, nothingToAsk } from "./calc";
import { instantiate, instantiateCase } from "@/content/formulas";
import { evaluate } from "./evaluate";
import { pickExercise } from "./planner";
import { getScheduler, type Scheduler } from "./scheduler";
import { replay } from "./state";
import { Grade, type CaseStepResponse, type StudyEvent } from "./types";

let s: Scheduler;
beforeAll(async () => {
  s = await getScheduler();
});

const kase = CaseExercise.parse({
  id: "pripad",
  type: "case",
  prompt: "Klientka, {weight} kg.",
  params: { sex: { choices: [{ value: "F", label: "žena" }] }, age: { min: 30, max: 30, step: 1 }, height: { min: 165, max: 165, step: 1 }, weight: { min: 70, max: 70, step: 1 }, coef: { choices: [{ value: 0.1, label: "0,1" }] } },
  steps: [
    { type: "numeric", id: "bmr", prompt: "Spočítej BMR.", formula: "bmr-mifflin", unit: "kcal", tolerance: { abs: 10 }, formulaText: "10 × kg + 6,25 × cm − 5 × věk − 161" },
    { type: "numeric", id: "neat", prompt: "BMR = {bmr} kcal. NEAT?", formula: "neat", unit: "kcal", tolerance: { abs: 5 } },
    { type: "choice", prompt: "Kterou rovnici zvolíš, když znáš % tuku?", options: [{ text: "Katch-McArdle", correct: true }, { text: "Harris-Benedict" }] },
  ],
});
const given: CaseStepResponse = { type: "given" };
const right: CaseStepResponse = { type: "choice", selected: [0], guessed: false };
const wrong: CaseStepResponse = { type: "choice", selected: [1], guessed: false };

const ev = (pointId: string, exerciseId: string, outcome: StudyEvent["outcome"], i: number, extra: Partial<StudyEvent> = {}): StudyEvent => ({
  id: `${pointId}-${i}`,
  pointId,
  at: new Date(Date.parse("2026-11-20T10:00:00Z") + i * 86400_000).toISOString(),
  kind: "answer",
  exerciseId,
  grade: outcome === "correct" ? Grade.Good : outcome === "partial" ? Grade.Hard : Grade.Again,
  outcome,
  ...extra,
});

describe("short cases: calculations given, decisions graded", () => {
  it("grades only the asked steps", () => {
    expect(evaluate(kase, { type: "case", seed: 1, steps: [given, given, right] }).outcome).toBe("correct");
    expect(evaluate(kase, { type: "case", seed: 1, steps: [given, given, wrong] }).outcome).toBe("wrong");
    expect(evaluate(kase, { type: "case", seed: 1, steps: [given, given, { type: "dontKnow" }] }).outcome).toBe("unknown");
  });

  it("marks a case whose calculations were all right (even if a decision was wrong)", () => {
    const full = { type: "case" as const, seed: 1, steps: [{ type: "numeric" as const, value: "1420" }, { type: "numeric" as const, value: "142" }, wrong] };
    const e = evaluate(kase, full);
    expect(e.outcome).toBe("partial");
    expect(caseCalcOk(kase, full.steps, e)).toBe(true);
    const slip = { ...full, steps: [{ type: "numeric" as const, value: "1500" }, full.steps[1], right] };
    expect(caseCalcOk(kase, slip.steps, evaluate(kase, slip))).toBe(false);
    // A short run (calculations given) never counts as having calculated.
    expect(caseCalcOk(kase, [given, given, right], evaluate(kase, { type: "case", seed: 1, steps: [given, given, right] }))).toBe(false);
  });

  it("a case gives every calculation worked out, from the first time: only the decisions are asked", () => {
    expect(givenSteps(kase)).toEqual([true, true, false]);
    expect(askedShare(kase)).toBeCloseTo(1 / 3);
    expect(pickExercise([kase], undefined, NONE_MASTERED).id).toBe("pripad");
  });
});

describe("each calculation type has to be right only once, anywhere", () => {
  const seed = 7;
  const inst = instantiateCase(kase, seed);
  const value = (i: number) => String((inst.steps[i] as { answer: number }).answer);
  const BMR = "bmr-mifflin|kcal";
  const NEAT = "neat|kcal";

  it("records the types answered right in a case: a hint doesn't matter, a slip or a given step doesn't count", () => {
    const steps = (a: CaseStepResponse, b: CaseStepResponse): CaseStepResponse[] => [a, b, right];
    expect(calcDoneIn(kase, { type: "case", seed, steps: steps({ type: "numeric", value: value(0) }, { type: "numeric", value: value(1) }) }).sort()).toEqual([BMR, NEAT]);
    expect(calcDoneIn(kase, { type: "case", seed, steps: steps({ type: "numeric", value: value(0) }, { type: "numeric", value: value(1), hint: true }) }).sort()).toEqual([BMR, NEAT]);
    expect(calcDoneIn(kase, { type: "case", seed, steps: steps({ type: "numeric", value: "1" }, { type: "numeric", value: value(1) }) })).toEqual([NEAT]);
    expect(calcDoneIn(kase, { type: "case", seed, steps: steps(given, { type: "dontKnow" }) })).toEqual([]);
  });

  it("records a standalone calculation answered right (also with the hint), and nothing for other exercise types", () => {
    const calc: Exercise = { id: "vypocet", version: 1, type: "numeric", prompt: "Spočítej BMI", formula: "bmi", params: { weight: { min: 70, max: 70, step: 1 }, height: { min: 170, max: 170, step: 1 } }, unit: "kg/m²", tolerance: { abs: 0.1 }, decimals: 1 };
    const answer = String(instantiate(calc, 3).answer);
    expect(calcDoneIn(calc, { type: "numeric", value: answer, seed: 3 })).toEqual([calcKey(calc)]);
    expect(calcDoneIn(calc, { type: "numeric", value: "99", seed: 3 })).toEqual([]);
    expect(calcDoneIn(calc, { type: "dontKnow" })).toEqual([]);
    expect(calcDoneIn(kase, { type: "dontKnow" })).toEqual([]);
  });

  it("collects the types per point and over all points", () => {
    const states = replay(
      [
        ev("kaz.a", "pripad", "partial", 0, { calcDone: [NEAT] }),
        ev("kaz.a", "pripad", "correct", 1, { calcDone: [BMR, NEAT] }),
        ev("en.b", "vypocet", "correct", 2, { calcDone: ["bmi|kg/m²"] }),
        ev("en.c", "vypocet", "wrong", 3),
      ],
      s,
    );
    expect(states.get("kaz.a")?.calcDone).toEqual([BMR, NEAT]);
    expect(states.get("en.c")?.calcDone).toEqual([]);
    expect([...masteredCalcs(states)].sort()).toEqual([BMR, "bmi|kg/m²", NEAT].sort());
  });

  it("'Ukaž výpočet' (an intro marked shownWorked) retires the calculation and its type, and is not an answer", () => {
    const before = replay([ev("en.bmr", "kdy", "correct", 0)], s).get("en.bmr")!;
    const shown: StudyEvent = { id: "w1", pointId: "en.bmr", at: "2026-11-30T10:00:00Z", kind: "intro", shownWorked: true, exerciseId: "vypocet", calcDone: [BMR] };
    const after = replay([ev("en.bmr", "kdy", "correct", 0), shown], s).get("en.bmr")!;
    expect(isSolved(after, "vypocet")).toBe(true);
    expect(after.calcDone).toEqual([BMR]);
    expect(masteredCalcs([after]).has(BMR)).toBe(true);
    // Its memory is untouched: same card, answers, outcomes and status inputs.
    for (const k of ["card", "answers", "correct", "recent", "lastOutcome", "lastAnsweredAt", "lastGrade", "introducedAt"] as const) expect(after[k]).toEqual(before[k]);
    // A plain intro (the explanation card) changes nothing of the kind.
    const intro = replay([{ id: "i1", pointId: "en.x", at: "2026-11-30T10:00:00Z", kind: "intro", exerciseId: "vypocet", calcDone: [BMR] }], s).get("en.x")!;
    expect(intro.calcDone).toEqual([]);
    expect(isSolved(intro, "vypocet")).toBe(false);
  });

  it("a standalone calculation of a mastered type is not asked; a point with nothing else has nothing to ask", () => {
    const calc: Exercise = { id: "vypocet", version: 1, type: "numeric", prompt: "Spočítej BMR", formula: "bmr-mifflin", params: {}, unit: "kcal", tolerance: { abs: 10 }, decimals: 0 };
    const choice: Exercise = { id: "kdy", version: 1, type: "choice", prompt: "?", multiple: false, options: [{ text: "a", correct: true }, { text: "b", correct: false }] };
    const st = replay([ev("en.bmr", "kdy", "correct", 0)], s).get("en.bmr");
    for (let i = 0; i < 5; i++) expect(pickExercise([calc, choice], st, new Set([BMR])).id).toBe("kdy");
    expect(pickExercise([calc, choice], undefined, NONE_MASTERED).id).toBe("kdy"); // early: recognition first
    expect(nothingToAsk([calc], st, new Set([BMR]))).toBe(true);
    expect(nothingToAsk([calc], st, NONE_MASTERED)).toBe(false);
    expect(nothingToAsk([calc, choice], st, new Set([BMR]))).toBe(false);
  });
});

describe("a calculation solved once gives way to the point's other questions", () => {
  const calc: Exercise = { id: "vypocet", version: 1, type: "numeric", prompt: "Spočítej", formula: "bmi", params: {}, unit: "", tolerance: { abs: 0.1 }, decimals: 1 };
  const choice: Exercise = { id: "kategorie", version: 1, type: "choice", prompt: "?", multiple: false, options: [{ text: "a", correct: true }, { text: "b", correct: false }] };
  const explain: Exercise = { id: "vysvetli", version: 1, type: "explain", prompt: "Vysvětli", keyPoints: ["a", "b"], modelAnswer: "Vzor odpovědi" };

  it("keeps asking an unsolved calculation, then stops once it was right", () => {
    const wrongOnce = replay([ev("p", "kategorie", "correct", 0), ev("p", "vypocet", "wrong", 1)], s).get("p");
    expect(isSolved(wrongOnce, "vypocet")).toBe(false);
    // the planner still rotates to it (least used first; last one is skipped)
    const later = replay([ev("p", "kategorie", "correct", 0), ev("p", "vypocet", "wrong", 1), ev("p", "vysvetli", "correct", 2)], s).get("p");
    expect(pickExercise([calc, choice, explain], later).id).toBe("vypocet");

    const solved = replay([ev("p", "kategorie", "correct", 0), ev("p", "vypocet", "correct", 1), ev("p", "vysvetli", "correct", 2)], s).get("p");
    for (let i = 0; i < 5; i++) expect(pickExercise([calc, choice, explain], solved).id).not.toBe("vypocet");
  });

  it("counts earlier answers given with the hint (correct, graded Hard) as solved", () => {
    const st = replay([ev("p", "vypocet", "correct", 0, { grade: Grade.Hard, hintUsed: true })], s).get("p");
    expect(isSolved(st, "vypocet")).toBe(true);
  });

  it("still asks a calculation when the point has nothing else", () => {
    const st = replay([ev("p", "vypocet", "correct", 0)], s).get("p");
    expect(pickExercise([calc], st).id).toBe("vypocet");
  });
});

describe("content: formulas are shown, never asked by heart", () => {
  const points = content.points as PointWithTopic[];
  type Calc = { id: string; c: { formulaText?: string; hint?: string } };
  const calcs: Calc[] = points.flatMap((p): Calc[] =>
    p.exercises.flatMap((e): Calc[] =>
      e.type === "numeric" ? [{ id: `${p.id}/${e.id}`, c: e }] : e.type === "case" ? e.steps.flatMap((st, i): Calc[] => (st.type === "numeric" ? [{ id: `${p.id}#${i + 1}`, c: st }] : [])) : [],
    ),
  );

  it("every calculation shows its formula, unless the hint is the fact being tested", () => {
    expect(calcs.length).toBeGreaterThan(50);
    expect(calcs.filter((x) => !x.c.formulaText && !x.c.hint).map((x) => x.id)).toEqual([]);
    expect(calcs.filter((x) => x.c.formulaText).length).toBeGreaterThan(40);
  });

  it("every case with calculations has something left to decide once they are all mastered", () => {
    const cases = points.flatMap((p) => p.exercises.flatMap((e) => (e.type === "case" ? [{ id: `${p.id}/${e.id}`, e }] : [])));
    expect(cases.length).toBeGreaterThan(10);
    expect(cases.filter(({ e }) => e.steps.every((st) => st.type === "numeric")).map((x) => x.id)).toEqual([]);
  });

  it("no question asks to write an equation from memory, and explanations don't require the constants", () => {
    const all = points.flatMap((p) => p.exercises.map((e) => ({ id: `${p.id}/${e.id}`, e })));
    expect(all.filter(({ e }) => /napiš.*rovnici/i.test(e.prompt)).map((x) => x.id)).toEqual([]);
    const mifflin = points.find((p) => p.id === "en.bmr-mifflin")!;
    const katch = points.find((p) => p.id === "en.bmr-katch")!;
    for (const e of [...mifflin.exercises, ...katch.exercises]) if (e.type === "explain") expect(e.keyPoints.join(" ")).not.toMatch(/6,25|161|21,6|370/);
  });
});
