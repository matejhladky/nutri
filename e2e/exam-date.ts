/**
 * The exam date the e2e server runs with (LEARNER_1_EXAM_DATE, playwright.config.ts): always DAYS_LEFT study days
 * ahead, so the suite never meets an exam that has already passed. Study days start at 04:00 Europe/Prague.
 */
export const E2E_DAYS_LEFT = 30;
const studyDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date(Date.now() - 4 * 3600e3));
export const E2E_EXAM_DATE = new Date(Date.parse(`${studyDay}T12:00:00Z`) + E2E_DAYS_LEFT * 86400e3).toISOString().slice(0, 10);
