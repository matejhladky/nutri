/**
 * Recall first: a four-option question shows the question alone first; she answers from memory (in her own words, or
 * only in her head), then the options appear and she picks one as in the written test. Not for questions that only
 * make sense with their options: several right answers, "which statement…", "which of these…", "what is not…".
 */
import type { ChoiceExercise } from "@/content/schema";

const NEEDS_OPTIONS =
  /(výrok|tvrzení|z toho|z těchto|z uvedených|z následujících|formulac|možnost|(?<!\p{L})platí\?|nesprávn|nevhodn|chybn|(?<!\p{L})ne(?:ní|jsou|platí|patří|tvoří|způsobuje|sníží|uvádějí|uvádí|doporučíš|doporučuje|podporuje|vylučuje)(?!\p{L}))/iu;

export const recallFirst = (ex: Pick<ChoiceExercise, "prompt" | "multiple">): boolean => !ex.multiple && !NEEDS_OPTIONS.test(ex.prompt);
