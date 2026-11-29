import "server-only";
/**
 * Admin area: who may see it, and the read-only data it shows. Learner data is read through `readOnly(db)`, so no
 * admin page can write events, point state, settings or reports — whatever the code above it does.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LEARNER_IDS, type LearnerId } from "@/lib/learner";
import type { PointState } from "@/engine/types";
import type { Timing } from "@/engine/planner";
import type { ActivityRow } from "@/lib/activity";
import { pointsById } from "@/lib/content";
import type { ProfileSnapshot } from "@/client/store";
import { buddySummary } from "./buddy";
import { getDb, readOnly } from "./db";
import { getLearner, learnerLabel, learnerPassphrase } from "./learners";
import { ADMIN_COOKIE, verifyAdminToken } from "./session";
import {
  getAnswersByDay,
  getExtraAnswersByDay,
  getExtraAnswersToday,
  getObservedTiming,
  getSettings,
  listActivity,
  listReports,
  readStates,
  type ReportRow,
  type Settings,
} from "./store";

const typeOf = (pointId: string, exerciseId: string) => pointsById.get(pointId)?.exercises.find((e) => e.id === exerciseId)?.type;

/** For admin pages and layouts: redirect to the admin login unless this is an admin session. */
export async function requireAdmin(): Promise<void> {
  if (!(await verifyAdminToken((await cookies()).get(ADMIN_COOKIE)?.value))) redirect("/admin/login");
}

/** Learners that can log in (have a passphrase), for the admin's switcher. */
export const adminLearners = () => LEARNER_IDS.filter((id) => learnerPassphrase(id)).map((id) => ({ id, label: learnerLabel(id) }));

export type LearnerOverviewData = {
  id: LearnerId;
  label: string;
  examDate: string;
  settings: Settings;
  states: Record<string, PointState>;
  answersByDay: Record<string, number>;
  /** Of those, answers given after that day's plan was already complete. */
  extraByDay: Record<string, number>;
  reports: ReportRow[];
  /** What she did in the app besides answering (opens, notices, finished plans). */
  activity: ActivityRow[];
  /** Her measured pace (median minutes per question type) and review success rate. */
  timing: Timing;
  now: string;
};

export async function learnerOverview(id: LearnerId, now = new Date()): Promise<LearnerOverviewData> {
  const db = readOnly(await getDb());
  const [states, settings, answersByDay, extraByDay, reports, activity, timing] = await Promise.all([
    readStates(id, db),
    getSettings(id, db),
    getAnswersByDay(id, now, 14, db),
    getExtraAnswersByDay(id, now, 14, db),
    listReports(id, db),
    listActivity(id, db),
    getObservedTiming(id, typeOf, db),
  ]);
  return {
    id,
    label: learnerLabel(id),
    examDate: getLearner(id).examDate,
    settings,
    states,
    answersByDay,
    extraByDay,
    reports,
    activity,
    timing,
    now: now.toISOString(),
  };
}

/**
 * Everything her app would load right now (the same data as /api/state), read-only — for the admin profile preview,
 * which renders her real pages from it.
 */
export async function learnerSnapshot(id: LearnerId, now = new Date()): Promise<ProfileSnapshot> {
  const db = readOnly(await getDb());
  const [states, settings, reports, timing, answersByDay, extraToday, buddy] = await Promise.all([
    readStates(id, db),
    getSettings(id, db),
    listReports(id, db),
    getObservedTiming(id, typeOf, db),
    getAnswersByDay(id, now, 14, db),
    getExtraAnswersToday(id, now, db),
    buddySummary(id, now),
  ]);
  return {
    learner: getLearner(id),
    states,
    settings,
    reports: reports.filter((r) => !r.resolved).map((r) => ({ pointId: r.pointId, exerciseId: r.exerciseId })),
    timing,
    answersByDay,
    extraToday,
    buddy,
  };
}
