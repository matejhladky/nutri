/**
 * The exam dates the e2e server runs with (LEARNER_n_EXAM_DATE, playwright.config.ts): always some study days ahead, so
 * the suite never meets an exam that has already passed. Learner 2's is five days after learner 1's, so each visibly
 * counts down to her own. Study days start at 04:00 Europe/Prague.
 */
export const E2E_DAYS_LEFT = 30;
export const E2E_DAYS_LEFT_2 = E2E_DAYS_LEFT + 5;
const studyDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date(Date.now() - 4 * 3600e3));
const examIn = (days: number) => new Date(Date.parse(`${studyDay}T12:00:00Z`) + days * 86400e3).toISOString().slice(0, 10);
export const E2E_EXAM_DATE = examIn(E2E_DAYS_LEFT);
export const E2E_EXAM_DATE_2 = examIn(E2E_DAYS_LEFT_2);
