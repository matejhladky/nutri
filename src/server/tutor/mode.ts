import "server-only";
import { tutorProvider } from "./provider";

export type TutorMode = "off" | "admin" | "on";

/**
 * TUTOR=on: learners and the admin's preview; TUTOR=admin: the admin's preview only (to try it before she gets it);
 * anything else, or no model (ANTHROPIC_API_KEY, or TUTOR_FAKE=1 locally): off.
 */
export function tutorMode(): TutorMode {
  const m = process.env.TUTOR?.trim();
  if (m !== "on" && m !== "admin") return "off";
  return tutorProvider() ? m : "off";
}
