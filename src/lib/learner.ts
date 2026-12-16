/**
 * One known learner — l1 Lucka — identified by her passphrase (no accounts). Shared by server and client.
 * The id is stored with every row of personal data — never rename it. (Until December 2026 there was a second learner,
 * l2; her rows may still exist in old backups, and the scoping by learner id stays.)
 */
export const LEARNER_IDS = ["l1"] as const;
export type LearnerId = (typeof LEARNER_IDS)[number];
export const isLearnerId = (x: unknown): x is LearnerId => (LEARNER_IDS as readonly unknown[]).includes(x);

/** What the client needs to know about the signed-in learner. `name` is the vocative used in the greeting ("Lucko"). */
export type Learner = { id: LearnerId; name: string; examDate: string };

/**
 * Every API call names the learner its page was rendered for. The server refuses (409) when the session cookie now
 * belongs to someone else — a stale tab can then never send or read another learner's data.
 */
export const LEARNER_HEADER = "x-nutri-learner";
