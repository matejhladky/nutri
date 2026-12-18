/**
 * Two known learners — l1 Lucka, l2 Danča — each identified by her own passphrase (no accounts). Shared by server and
 * client. Ids are stored with every row of personal data — never rename them. (Danča's login was off from 16 to
 * 18 Dec 2026, between the two exam runs; her id and rows stayed hers.)
 */
export const LEARNER_IDS = ["l1", "l2"] as const;
export type LearnerId = (typeof LEARNER_IDS)[number];
export const isLearnerId = (x: unknown): x is LearnerId => (LEARNER_IDS as readonly unknown[]).includes(x);

/** What the client needs to know about the signed-in learner. `name` is the vocative used in the greeting ("Lucko"). */
export type Learner = { id: LearnerId; name: string; examDate: string };

/**
 * Every API call names the learner its page was rendered for. The server refuses (409) when the session cookie now
 * belongs to someone else — a stale tab can then never send or read another learner's data.
 */
export const LEARNER_HEADER = "x-nutri-learner";
