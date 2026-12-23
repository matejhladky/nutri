/** FSRS grades used by the app. Easy (4) is deliberately not used — see docs/architecture.md. */
export const Grade = { Again: 1, Hard: 2, Good: 3 } as const;
export type Grade = (typeof Grade)[keyof typeof Grade];

/** unknown = learner pressed "Nevím". */
export type Outcome = "correct" | "partial" | "wrong" | "unknown";

export type Response =
  | { type: "dontKnow" }
  /** `text`: what she wrote from memory before revealing the answer (for the tutor; grading ignores it). */
  | { type: "reveal"; selfGrade: "again" | "hard" | "good"; text?: string }
  /**
   * `selected` are indices into the exercise's ORIGINAL option order (shuffling is a UI concern). `recall`: what she
   * wrote from memory before the options appeared (for the tutor; grading ignores it).
   */
  | { type: "choice"; selected: number[]; guessed: boolean; recall?: string }
  | { type: "numeric"; value: string; seed: number }
  | { type: "explain"; covered: number[]; text?: string }
  | { type: "case"; seed: number; steps: CaseStepResponse[] };

/** Response to one step of a client case (choice indices refer to the ORIGINAL option order). */
export type CaseStepResponse =
  | { type: "dontKnow" }
  /** A calculation step shown already worked out (a solved case repeated: only the decisions are asked). */
  | { type: "given" }
  | { type: "numeric"; value: string; hint?: boolean }
  | { type: "choice"; selected: number[]; guessed: boolean }
  | { type: "explain"; covered: number[] }
  | { type: "reveal"; selfGrade: "again" | "hard" | "good" };

export type Evaluation = {
  outcome: Outcome;
  grade: Grade;
  /** numeric only */
  expected?: number;
  steps?: string[];
  prompt?: string;
  /** case only: outcome per step */
  stepOutcomes?: Outcome[];
};

/** Serialised ts-fsrs card (dates as ISO strings) — what we persist. */
export type MemoryCard = {
  stability: number;
  stabilityFast: number;
  difficulty: number;
  dueAt: string;
  lastReviewAt: string | null;
  state: number;
  scheduleStatus: string;
  cardId: string;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
};

/** Append-only learner event. The event log is the source of truth; point state is derived from it. */
export type StudyEvent = {
  /** Client-generated UUID — makes submission idempotent. */
  id: string;
  pointId: string;
  at: string;
  kind: "intro" | "answer";
  /** intro: learner pressed "Už to znám" */
  skippedIntro?: boolean;
  /**
   * intro: she chose to see a standalone calculation (`exerciseId`) worked out instead of calculating it ("Ukaž
   * výpočet"). The exercise and its calculation type count as done; the point's memory (card, answers, status) is
   * untouched — it is not an answer. Recorded as an intro so that an older reducer reads it harmlessly (rollback).
   */
  shownWorked?: boolean;
  exerciseId?: string;
  exerciseVersion?: number;
  /** choice | reveal | explain | numeric | case — lets the state tell recognition from production evidence. */
  exerciseType?: "choice" | "reveal" | "explain" | "numeric" | "case";
  outcome?: Outcome;
  grade?: Grade;
  hintUsed?: boolean;
  response?: Response;
  durationMs?: number;
  /** answer: given after today's plan was already complete ("nad plán"). Display only; scheduling ignores it. */
  extra?: boolean;
  /** case answer: every calculation step was answered correctly (the case's calculations are mastered). */
  calcOk?: boolean;
  /**
   * Calculation types answered right in this answer ("bmr-mifflin|kcal"; src/engine/calc.ts calcDoneIn). Set by the
   * client; for older events the server derives it from the saved response when replaying.
   */
  calcDone?: string[];
};

export type PointState = {
  pointId: string;
  introducedAt: string | null;
  card: MemoryCard | null;
  answers: number;
  correct: number;
  lastOutcome: Outcome | null;
  lastAnsweredAt: string | null;
  lastExerciseId: string | null;
  exerciseCounts: Record<string, number>;
  /**
   * Per exercise: answers that solved it (outcome correct; for a case also all calculations right). A solved
   * calculation is not asked again while the point has other questions; a solved case repeats only its decisions.
   */
  solved?: Record<string, number>;
  /** Calculation types she got right at least once in this point's exercises (sorted; see src/engine/calc.ts). */
  calcDone?: string[];
  /** Most recent outcomes, newest last (max 5). */
  recent: Outcome[];
  /** Study day (YYYY-MM-DD) of the latest failure and how many failures happened that day. */
  failDay?: string | null;
  failsThatDay?: number;
  /** Grade of the latest answer (Good = unaided, not guessed). */
  lastGrade?: Grade | null;
  /** Good answers on production exercises (recall / explanation / calculation / case), not just recognition. */
  productionGood?: number;
  /** Reducer version that produced this state; older cached states are rebuilt on read. */
  v?: number;
};
