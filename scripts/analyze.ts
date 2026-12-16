/**
 * Learner analysis from a production backup (`pnpm db:backup`, see docs/deploy.md). Read-only: prints a report.
 *
 *   pnpm analyze backups/nutri-….json                     report per learner
 *   pnpm analyze backups/nutri-….json --sim [--seeds=6]   + simulated rest of the week, a few study options
 *
 * The event log is replayed with the app's own engine (the same states the app computes). The report:
 *  - answers per study day, accuracy, answer-minutes (sum of durations, walk-aways > 10 min ignored)
 *  - calibration: FSRS-predicted recall before each review answer vs. what she answered, per exercise type
 *    (multiple choice is the written-exam format; reveal/explain are self-graded)
 *  - key/extra points met; per written-exam criterion: share seen, predicted recall at the exam
 *  - points she struggles with; accuracy per topic
 * With --sim: the days from the export until the day before the exam, learner model calibrated per exercise type from
 * her own review answers, budget = her recent answer-minutes per day (override BUDGET_l1=…). Options:
 *  plan          daily plan, then "Pokračovat dál"
 *  topics-after  daily plan, then topic practice in her thinnest written-exam topics (TOPIC_MIN minutes each, default 20)
 *  topics-first  that topic practice first, then the daily plan
 * The written-exam ESTIMATE is a model for comparing options, not a prediction: questions spread evenly over the core
 * points, a never-seen point answered right with probability G (default 0.35: guessing + lectures; an ASSUMPTION), a
 * seen one at recall × her multiple-choice calibration.
 */
import { readFileSync } from "node:fs";
import { getScheduler, retrievability } from "../src/engine/scheduler";
import { applyEvent, pointStatus, replay } from "../src/engine/state";
import { dailyPlan, examMoment, nextCard, type SessionItem, type Timing } from "../src/engine/planner";
import { dayKey } from "../src/engine/time";
import { Grade, type PointState, type StudyEvent } from "../src/engine/types";
import { rng } from "../src/content/formulas";
import { EXAM_DATE as CURRENT_EXAM_DATE } from "../src/lib/exam";
import type { ContentBundle, PointWithTopic } from "../src/content/schema";
/** The exam the backup's run led up to: the current one, or EXAM_DATE=YYYY-MM-DD for an older run (December 2026: 2026-12-05). */
const EXAM_DATE = process.env.EXAM_DATE ?? CURRENT_EXAM_DATE;

type Backup = {
  exportedAt: string;
  tables: {
    events: { learner_id: string; payload: StudyEvent }[];
    point_state: { learner_id: string; point_id: string; state: PointState }[];
    settings: { key: string; value: { dailyMinutes?: number } }[];
  };
};

const file = process.argv[2];
if (!file) {
  console.error("usage: pnpm analyze backups/nutri-….json [--sim] [--seeds=6]");
  process.exit(1);
}
const backup = JSON.parse(readFileSync(file, "utf8")) as Backup;
const SIM = process.argv.includes("--sim");
const SEEDS = Number(process.argv.find((a) => a.startsWith("--seeds="))?.split("=")[1] ?? 6);
const G = Number(process.env.G ?? 0.35);
const TOPIC_MIN = Number(process.env.TOPIC_MIN ?? 20);

const bundle = JSON.parse(readFileSync("src/generated/content.json", "utf8")) as ContentBundle;
const points: PointWithTopic[] = bundle.points;
const byId = new Map(points.map((p) => [p.id, p]));
const s = await getScheduler();
const exam = examMoment(EXAM_DATE);
const NOW = new Date(backup.exportedAt);
const criteria = new Map<string, { label: string; written: boolean }>();
for (const c of bundle.competencies) for (const k of c.criteria) criteria.set(k.id, { label: k.label, written: k.method.includes("P") && Number(c.id) <= 4 });
const written = [...criteria].filter(([, v]) => v.written).map(([k]) => k);
const isWritten = (p: PointWithTopic) => criteria.get(p.criteria[0])?.written ?? false;
const core = points.filter((p) => p.tier !== "C");
const TYPES = ["choice", "reveal", "explain", "numeric", "case"] as const;
type ExType = (typeof TYPES)[number];

const pct = (a: number, n: number) => (n ? Math.round((100 * a) / n) : 0);
const R = (st: PointState | undefined, at: Date) => (st?.card ? retrievability(s, st.card, at) : 0);
const typeOf = (e: StudyEvent): ExType | undefined =>
  (e.exerciseType as ExType | undefined) ?? (byId.get(e.pointId)?.exercises.find((x) => x.id === e.exerciseId)?.type as ExType | undefined);
const hm = (iso: string) => new Date(iso).toLocaleTimeString("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });

/** The planner's timing input, computed as the server does (src/server/store.ts getObservedTiming). */
function observedTiming(evs: StudyEvent[]): Timing {
  const by = new Map<string, number[]>();
  let n = 0;
  let ok = 0;
  for (const e of evs.filter((x) => x.kind === "answer").slice(-400)) {
    const t = typeOf(e);
    if (t && e.durationMs && e.durationMs < 600_000) by.set(t, [...(by.get(t) ?? []), e.durationMs / 60_000]);
    if (e.outcome && e.outcome !== "unknown") {
      n++;
      if (e.outcome === "correct") ok++;
    }
  }
  const out: Timing = {};
  for (const [t, xs] of by) if (xs.length >= 8) (out as Record<string, number>)[t] = Math.round(xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] * 100) / 100;
  if (n >= 30) out.successRate = Math.round((ok / n) * 100) / 100;
  return out;
}

/** Her answers to points in review state, per exercise type: predicted recall vs. outcome; mean answer minutes. */
function calibration(evs: StudyEvent[]) {
  const st = new Map<string, PointState>();
  const agg = new Map<string, { n: number; pred: number; ok: number; part: number; unk: number }>();
  const dur = new Map<string, number[]>();
  for (const e of evs) {
    const prev = st.get(e.pointId);
    const t = typeOf(e);
    if (e.kind === "answer" && t) {
      if (e.durationMs && e.durationMs < 600_000) dur.set(t, [...(dur.get(t) ?? []), e.durationMs / 60_000]);
      if (prev?.card && prev.card.scheduleStatus === "review") {
        const a = agg.get(t) ?? { n: 0, pred: 0, ok: 0, part: 0, unk: 0 };
        a.n++;
        a.pred += retrievability(s, prev.card, new Date(e.at));
        if (e.outcome === "correct") a.ok++;
        else if (e.outcome === "partial") a.part++;
        else if (e.outcome === "unknown") a.unk++;
        agg.set(t, a);
      }
    }
    st.set(e.pointId, applyEvent(prev, e, s));
  }
  const DEFAULT_MIN: Record<ExType, number> = { choice: 0.5, reveal: 0.5, explain: 1.4, numeric: 1.3, case: 4 };
  const model = {} as Record<ExType, { pass: number; good: number; minutes: number }>;
  for (const t of TYPES) {
    const a = agg.get(t);
    const d = dur.get(t) ?? [];
    model[t] = {
      // P(pass = correct or partial) = recall × this factor; a pass is "correct" (Good) with probability `good`
      pass: a && a.n >= 10 ? Math.min(1, (a.ok + a.part) / a.pred) : 0.85,
      good: a && a.ok + a.part ? a.ok / (a.ok + a.part) : 0.8,
      minutes: d.length >= 5 ? d.reduce((x, y) => x + y, 0) / d.length : DEFAULT_MIN[t],
    };
  }
  return { agg, model };
}

function writtenTable(st: Map<string, PointState>) {
  return written.map((c) => {
    const ps = core.filter((p) => p.criteria[0] === c);
    return {
      c,
      seen: pct(ps.filter((p) => st.get(p.id)?.introducedAt).length, ps.length),
      recall: pct(ps.reduce((a, p) => a + R(st.get(p.id), exam), 0), ps.length),
    };
  });
}

function examEstimate(st: Map<string, PointState>, fChoice: number) {
  const val = (p: PointWithTopic) => (st.get(p.id)?.introducedAt ? Math.max(G, R(st.get(p.id), exam) * fChoice) : G);
  const mean = (ps: PointWithTopic[]) => ps.reduce((a, p) => a + val(p), 0) / ps.length;
  const wp = core.filter(isWritten);
  const oral = core.filter((p) => !isWritten(p));
  return {
    per: new Map(written.map((c) => [c, mean(core.filter((p) => p.criteria[0] === c))])),
    overall: mean(wp),
    key: mean(wp.filter((p) => p.tier === "A")),
    oralRecall: oral.reduce((a, p) => a + R(st.get(p.id), exam), 0) / oral.length,
  };
}

/** Study days to simulate: from the export (or SIM_FROM) up to the day before the exam. */
function simDays(): string[] {
  const from = process.env.SIM_FROM ?? dayKey(new Date(NOW.getTime() + 6 * 3600_000));
  const days: string[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); dayKey(d) < EXAM_DATE; d = new Date(d.getTime() + 86400_000)) days.push(dayKey(d));
  return days;
}

type Option = { name: string; topics: string[]; first: boolean };

function simulate(states0: Map<string, PointState>, model: ReturnType<typeof calibration>["model"], timing: Timing, dailyMinutes: number, budget: number, opt: Option) {
  const days = simDays();
  const res = { answers: days.map(() => 0), intros: days.map(() => 0), est: [] as ReturnType<typeof examEstimate>[] };
  for (let seed = 1; seed <= SEEDS; seed++) {
    const rand = rng(seed * 7919 + budget);
    const st = new Map([...states0].map(([k, v]) => [k, structuredClone(v)]));
    let id = 0;
    days.forEach((day, di) => {
      let now = new Date(`${day}T14:00:00+01:00`);
      const session: SessionItem[] = [];
      let used = 0;
      let beyond = false;
      // Topic practice on the first simulated day only (the last day with new material, when it is the only one).
      const topics = di === 0 ? [...opt.topics] : [];
      let topicStart = 0;
      for (let guard = 0; guard < 3000 && used < budget; guard++) {
        const inTopics = topics.length > 0 && (opt.first || beyond);
        if (inTopics && used - topicStart >= TOPIC_MIN) {
          topics.shift();
          topicStart = used;
          continue;
        }
        const mode = inTopics ? { kind: "topic" as const, topicId: topics[0] } : { kind: "daily" as const };
        const c = nextCard({ now, examDate: EXAM_DATE, points, states: st, session, mode, beyondGoal: beyond, dailyMinutes, retrievability: (x, t) => retrievability(s, x.card, t), timing });
        if (c.kind === "done") {
          if (c.reason === "wait" && c.nextAt) {
            now = new Date(Date.parse(c.nextAt) + 1000);
            continue;
          }
          if (mode.kind === "topic") {
            topics.shift();
            topicStart = used;
            continue;
          }
          if (c.reason === "goal-reached" && !beyond) {
            beyond = true;
            topicStart = used;
            continue;
          }
          break;
        }
        const base = { id: `sim${id++}`, at: now.toISOString(), pointId: c.pointId };
        if (c.kind === "intro") {
          st.set(c.pointId, applyEvent(st.get(c.pointId), { ...base, kind: "intro" } as StudyEvent, s));
          session.push({ pointId: c.pointId, kind: "intro", isNew: true });
          used += 0.6;
          res.intros[di]++;
          now = new Date(now.getTime() + 36_000);
          continue;
        }
        const ex = byId.get(c.pointId)!.exercises.find((e) => e.id === c.exerciseId)!;
        const m = model[ex.type as ExType];
        const x = st.get(c.pointId);
        const r = x?.card ? retrievability(s, x.card, now) : c.reason === "new" ? 0.5 : 0.8;
        const pass = rand() < Math.max(0.2, Math.min(1, r * m.pass));
        const good = pass && rand() < m.good;
        const outcome = !pass ? "wrong" : good ? "correct" : "partial";
        const grade = !pass ? Grade.Again : good ? Grade.Good : Grade.Hard;
        st.set(c.pointId, applyEvent(x, { ...base, kind: "answer", exerciseId: ex.id, exerciseType: ex.type, grade, outcome } as StudyEvent, s));
        session.push({ pointId: c.pointId, kind: "exercise", isNew: c.reason === "new" });
        used += m.minutes;
        res.answers[di]++;
        now = new Date(now.getTime() + m.minutes * 60_000);
      }
    });
    res.est.push(examEstimate(st, model.choice.pass));
  }
  return { days, ...res };
}

// Every learner in the backup (December 2026 backups also hold l2, the second learner of that run).
for (const learner of [...new Set(backup.tables.events.map((r) => r.learner_id))].sort()) {
  const evs = backup.tables.events
    .filter((r) => r.learner_id === learner)
    .map((r) => r.payload)
    .filter((e) => byId.has(e.pointId))
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  if (!evs.length) continue;
  const dailyMinutes = backup.tables.settings.find((r) => r.key === `learner:${learner}`)?.value.dailyMinutes ?? 45;
  console.log(`\n================ ${learner} · daily minutes ${dailyMinutes} · export ${backup.exportedAt} ================`);

  // ---- per study day
  const days = new Map<string, { ans: number; intro: number; ok: number; ms: number; first: string; last: string }>();
  for (const e of evs) {
    const d = dayKey(e.at);
    const x = days.get(d) ?? { ans: 0, intro: 0, ok: 0, ms: 0, first: e.at, last: e.at };
    if (e.kind === "intro") x.intro++;
    else {
      x.ans++;
      if (e.outcome === "correct") x.ok++;
      if (e.durationMs && e.durationMs < 600_000) x.ms += e.durationMs;
    }
    x.last = e.at;
    days.set(d, x);
  }
  console.log("study day    answers  new  correct  answer-min  from–to");
  for (const [d, x] of days)
    console.log(`${d}  ${String(x.ans).padStart(7)} ${String(x.intro).padStart(4)}  ${String(pct(x.ok, x.ans)).padStart(6)}%  ${String(Math.round(x.ms / 60000)).padStart(10)}   ${hm(x.first)}–${hm(x.last)}`);

  // ---- calibration
  const { agg, model } = calibration(evs);
  console.log("\nreview answers per type: predicted recall · correct / partial / Nevím (FSRS counts partial as a pass)");
  for (const t of TYPES) {
    const a = agg.get(t);
    if (a) console.log(`  ${t.padEnd(8)} n=${String(a.n).padStart(4)}  predicted ${pct(a.pred, a.n)}%  correct ${pct(a.ok, a.n)}%  partial ${pct(a.part, a.n)}%  Nevím ${pct(a.unk, a.n)}%`);
  }

  // ---- state now
  const states = replay(evs, s);
  const cache = backup.tables.point_state.filter((r) => r.learner_id === learner);
  const mismatch = cache.filter((r) => (states.get(r.point_id)?.answers ?? 0) !== r.state.answers).length;
  const timing = observedTiming(evs);
  const met = (ps: PointWithTopic[]) => ps.filter((p) => states.get(p.id)?.introducedAt).length;
  const A = points.filter((p) => p.tier === "A");
  const B = points.filter((p) => p.tier === "B");
  const safety = points.filter((p) => p.safety);
  const status: Record<string, number> = { new: 0, learning: 0, weak: 0, solid: 0 };
  for (const p of core) status[pointStatus(states.get(p.id), p)]++;
  console.log(`\nreplay: ${states.size} points, cached rows ${cache.length}, answer-count mismatches ${mismatch}`);
  console.log(`observed timing (median min): ${JSON.stringify(timing)}`);
  console.log(`key (A) ${met(A)}/${A.length} · extra (B) ${met(B)}/${B.length} · safety ${met(safety)}/${safety.length} · A+B status ${JSON.stringify(status)}`);
  const missing = A.filter((p) => !states.get(p.id)?.introducedAt);
  if (missing.length) console.log(`key points not met: ${missing.map((p) => `${p.id} (${p.title})`).join("; ")}`);
  for (const day of simDays()) {
    const plan = dailyPlan({ now: new Date(`${day}T08:00:00+01:00`), examDate: EXAM_DATE, points, states, dailyMinutes, retrievability: (x, t) => retrievability(s, x.card, t), timing });
    console.log(`plan ${day} (as of the export): ${plan.dueReviews} reviews in the plan + ${plan.deferredReviews} postponed, ${plan.newTarget} new, ~${plan.estimatedMinutes} min`);
  }

  console.log("\nwritten-exam criteria if she stopped now: seen · predicted recall at the exam (unseen = 0)");
  for (const r of writtenTable(states)) console.log(`  ${r.c.padEnd(3)} seen ${String(r.seen).padStart(3)}%  recall ${String(r.recall).padStart(3)}%  ${criteria.get(r.c)!.label.slice(0, 64)}`);

  const struggling = core
    .filter((p) => states.get(p.id)?.introducedAt)
    .map((p) => ({ p, st: states.get(p.id)!, r: R(states.get(p.id), exam) }))
    .filter((x) => x.st.lastOutcome !== "correct" || (x.st.card?.lapses ?? 0) >= 2)
    .sort((a, b) => a.p.tier.localeCompare(b.p.tier) || a.r - b.r);
  console.log(`\nstruggling (last answer not correct, or ≥ 2 lapses): ${struggling.length}, key ${struggling.filter((x) => x.p.tier === "A").length}`);
  for (const x of struggling.slice(0, 20))
    console.log(`  ${x.p.tier}${x.p.safety ? "!" : " "} ${x.p.criteria[0].padEnd(3)} ${x.p.id.padEnd(30)} right ${x.st.correct}/${x.st.answers}, last ${x.st.lastOutcome}  ${x.p.title.slice(0, 48)}`);

  const topics = new Map<string, { n: number; ok: number }>();
  for (const e of evs) {
    if (e.kind !== "answer") continue;
    const t = byId.get(e.pointId)!.topicId;
    const x = topics.get(t) ?? { n: 0, ok: 0 };
    x.n++;
    if (e.outcome === "correct") x.ok++;
    topics.set(t, x);
  }
  console.log(`\naccuracy by topic: ${[...topics].sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n).map(([t, x]) => `${t} ${pct(x.ok, x.n)}% (${x.n})`).join(" · ")}`);

  if (!SIM) continue;
  // ---- simulation
  const recent = [...days.values()].slice(-3);
  const budget = Number(process.env[`BUDGET_${learner}`] ?? Math.max(30, Math.round(recent.reduce((a, x) => a + x.ms, 0) / 60000 / recent.length)));
  const now0 = examEstimate(states, model.choice.pass);
  // Her thinnest written-exam criteria → their topics (where most of the criterion's points sit).
  const thin = [...now0.per].sort((a, b) => a[1] - b[1]).slice(0, 3).map(([c]) => c);
  const thinTopics = [
    ...new Set(
      thin.map((c) => {
        const n = new Map<string, number>();
        for (const p of core) if (p.criteria[0] === c) n.set(p.topicId, (n.get(p.topicId) ?? 0) + 1);
        return [...n].sort((a, b) => b[1] - a[1])[0][0];
      }),
    ),
  ];
  console.log(`\nSIM ${simDays().join(", ")} · ${budget} answer-min/day · ${SEEDS} seeds · multiple-choice factor ${model.choice.pass.toFixed(2)} · G ${G}`);
  console.log(`  now: written estimate ${pct(now0.overall, 1)}% (key ${pct(now0.key, 1)}%), weakest ${thin.map((c) => `${c} ${pct(now0.per.get(c)!, 1)}%`).join(", ")} → topics ${thinTopics.join(", ")}`);
  const options: Option[] = [
    { name: "plan", topics: [], first: false },
    { name: `topics-after (${TOPIC_MIN} min each)`, topics: thinTopics, first: false },
    { name: `topics-first (${TOPIC_MIN} min each)`, topics: thinTopics, first: true },
  ];
  for (const opt of options) {
    const r = simulate(states, model, timing, dailyMinutes, budget, opt);
    const avg = (f: (e: ReturnType<typeof examEstimate>) => number) => pct(r.est.reduce((a, e) => a + f(e), 0), r.est.length);
    const per = written.map((c) => `${c} ${avg((e) => e.per.get(c)!)}`).join("  ");
    console.log(
      `  ${opt.name.padEnd(28)} answers ${r.answers.map((n) => Math.round(n / SEEDS)).join("/")}, new ${r.intros.map((n) => Math.round(n / SEEDS)).join("/")} · written ${avg((e) => e.overall)}% (key ${avg((e) => e.key)}%) · oral-side recall ${avg((e) => e.oralRecall)}%`,
    );
    console.log(`      ${per}`);
  }
}
