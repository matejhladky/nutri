/**
 * App activity the admin overview shows besides answers: when she opened the app, whether she saw or closed a notice,
 * when she opened her guide page ("Jak na to") (ref "novinka" = through her notice's link, "menu" = from the menu),
 * on which study days she finished the plan, and when she played her song from the start (src/lib/song.ts). Recorded by
 * the learner's app (POST /api/activity).
 */
export const ACTIVITY_KINDS = ["open", "news-shown", "news-dismissed", "guide-opened", "plan-done", "song-played"] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** One kind + reference (a notice id, a study day "YYYY-MM-DD", where from, or "" for app opens), times, count. */
export type ActivityRow = { kind: ActivityKind; ref: string; firstAt: string; lastAt: string; count: number };
