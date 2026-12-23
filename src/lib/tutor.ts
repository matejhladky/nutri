/**
 * The tutor ("Zeptat se", and the correction under an answer): what the client sends and what the server streams
 * back. Shared by the API routes, the prompt builder, the chat sheet and the cards. The course material itself stays
 * the checked YAML; the tutor only explains around it (docs/architecture.md, 2026-12-18).
 */
import { z } from "zod";
import type { Outcome, Response as StudyResponse } from "@/engine/types";

/**
 * Her longest message, her messages per conversation, her messages per learner in any 24 hours, and the corrections
 * the app asks for her in any 24 hours (counted apart: they come with her answers, not from her).
 */
export const TUTOR_LIMITS = { message: 1000, perConversation: 20, perDay: 40, correctionsPerDay: 60 } as const;

/** The message the app sends for her right after she answers: the tutor corrects her answer (prompt.ts). */
export const CORRECTION_REQUEST = "Oprav mi odpověď.";

/** How she answered the exercise she asks about (same shapes as the study events; no hints, seeds or cases). */
export const TutorAnswer = z.union([
  z.object({ type: z.literal("dontKnow") }),
  /** No `selfGrade` yet: the answer is shown and she hasn't rated herself (the correction comes before that). */
  z.object({ type: z.literal("reveal"), selfGrade: z.enum(["again", "hard", "good"]).optional(), text: z.string().max(3000).optional() }),
  z.object({
    type: z.literal("choice"),
    selected: z.array(z.number().int().min(0).max(20)).max(20),
    guessed: z.boolean(),
    recall: z.string().max(1000).optional(),
  }),
  z.object({
    type: z.literal("explain"),
    covered: z.array(z.number().int().min(0).max(20)).max(20),
    text: z.string().max(3000).optional(),
  }),
]);
export type TutorAnswer = z.infer<typeof TutorAnswer>;

/** Where she opened the chat: the Výklad before practising, a topic page, or right after answering an exercise. */
export const TutorContext = z.object({
  pointId: z.string().min(1).max(120),
  place: z.enum(["intro", "topic", "exercise"]),
  exerciseId: z.string().min(1).max(80).optional(),
  answer: TutorAnswer.optional(),
});
export type TutorContext = z.infer<typeof TutorContext>;

/**
 * A new conversation carries its context; a later message names the conversation. `correction`: the app asks for her,
 * right after she answered (the message is CORRECTION_REQUEST).
 */
export const TutorPost = z.union([
  z.object({ context: TutorContext, correction: z.literal(true) }),
  z.object({ conversationId: z.uuid(), correction: z.literal(true) }),
  z.object({ context: TutorContext, message: z.string().trim().min(1).max(TUTOR_LIMITS.message) }),
  z.object({ conversationId: z.uuid(), message: z.string().trim().min(1).max(TUTOR_LIMITS.message) }),
]);
export type TutorPost = z.infer<typeof TutorPost>;

/** Flag a reply (or take the flag back) so the owner looks at it. */
export const TutorFlag = z.object({ messageId: z.number().int().positive(), flagged: z.boolean() });

/** The reply stream: one JSON object per line. */
export type TutorEvent =
  | { type: "start"; conversationId: string }
  | { type: "text"; text: string }
  | { type: "done"; messageId: number }
  | { type: "error"; reason: "refusal" | "failed"; message: string };

/** Answers of the API when no reply is streamed. `reason` tells the sheet what to offer. */
export type TutorRefusal = { error: string; reason?: "conversation-full" | "day-full" | "gone" | "off" };

export const TUTOR_TEXT = {
  failed: "Odpověď se nepodařilo načíst.",
  refusal: "Na tohle ti neodpovím. Zkus se zeptat jinak.",
  conversationFull: "Tenhle rozhovor je už dlouhý. Začni nový.",
  dayFull: "Na dnešek už bylo otázek dost. Zítra můžeš pokračovat.",
  off: "Chat teď není k dispozici.",
  gone: "Tenhle rozhovor už nejde najít. Začni nový.",
} as const;

/** Her recorded answer in the shape the tutor takes (calculations and cases: nothing to add). */
export function tutorAnswer(r: StudyResponse | null | undefined): TutorAnswer | undefined {
  switch (r?.type) {
    case "dontKnow":
      return { type: "dontKnow" };
    case "reveal":
      return { type: "reveal", selfGrade: r.selfGrade, ...own("text", r.text, 3000) };
    case "choice":
      return { type: "choice", selected: r.selected, guessed: r.guessed, ...own("recall", r.recall, 1000) };
    case "explain":
      return { type: "explain", covered: r.covered, ...own("text", r.text, 3000) };
    default:
      return undefined;
  }
}

/** What she wrote in her own words, if anything, under `key`. */
function own<K extends string>(key: K, text: string | undefined, max: number): Partial<Record<K, string>> {
  const t = text?.trim();
  return (t ? { [key]: t.slice(0, max) } : {}) as Partial<Record<K, string>>;
}

/**
 * Whether the tutor corrects her answer on its own, right after it: when she didn't know, didn't get it (fully)
 * right, only guessed, or wrote something in her own words to be read. A right pick with nothing written needs none.
 */
export function wantsCorrection(a: TutorAnswer | undefined, outcome?: Outcome): boolean {
  switch (a?.type) {
    case "dontKnow":
      return true;
    case "choice":
      return !!a.recall || a.guessed || (outcome !== undefined && outcome !== "correct");
    case "reveal":
      return !!a.text;
    case "explain":
      return !!a.text || (outcome !== undefined && outcome !== "correct");
    default:
      return false;
  }
}
