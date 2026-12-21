/**
 * The tutor chat ("Zeptat se"): what the client sends and what the server streams back. Shared by the API routes,
 * the prompt builder and the chat sheet. The course material itself stays the checked YAML; the tutor only explains
 * around it (docs/architecture.md, 2026-12-18).
 */
import { z } from "zod";
import type { Response as StudyResponse } from "@/engine/types";

/** Her longest message, her messages per conversation, and per learner in any 24 hours. */
export const TUTOR_LIMITS = { message: 1000, perConversation: 20, perDay: 40 } as const;

/** How she answered the exercise she asks about (same shapes as the study events; no hints, seeds or cases). */
export const TutorAnswer = z.union([
  z.object({ type: z.literal("dontKnow") }),
  z.object({ type: z.literal("reveal"), selfGrade: z.enum(["again", "hard", "good"]) }),
  z.object({ type: z.literal("choice"), selected: z.array(z.number().int().min(0).max(20)).max(20), guessed: z.boolean() }),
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

/** A new conversation carries its context; a later message names the conversation. */
export const TutorPost = z.union([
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
      return { type: "reveal", selfGrade: r.selfGrade };
    case "choice":
      return { type: "choice", selected: r.selected, guessed: r.guessed };
    case "explain":
      return { type: "explain", covered: r.covered, ...(r.text?.trim() ? { text: r.text.trim().slice(0, 3000) } : {}) };
    default:
      return undefined;
  }
}
