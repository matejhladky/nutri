"use client";
/**
 * Two quiet pictures on Dnes (also used by the admin overview):
 *  - ExamPath: a small calendar, a week a row, from her first recent study day to the exam — past days sized by
 *    answers, days off as specks, today ringed, the days left as small rings, the exam as a diamond. Compact on any
 *    screen; a distant exam's week follows the next five after a gap.
 *  - KnowledgeMap: every core point as one small square; each topic is a block 4 squares tall (as wide as the topic is
 *    big) filled column by column naučeno → rozpracováno → opakovat → zatím ne, so each block reads as a small progress
 *    bar and blocks wrap as whole units. Today's new points keep their status colour and get a dot (+ a one-off fade).
 * No targets, streaks or judgement.
 */
import { Fragment, type CSSProperties } from "react";
import type { PointWithTopic } from "@/content/schema";
import { pointStatus, type PointStatus } from "@/engine/state";
import { dayDiff, dayKey } from "@/engine/time";
import type { PointState } from "@/engine/types";
import { topicsById } from "@/lib/content";
import { plural } from "@/lib/format";
import { statusMeta } from "./StatusDot";

const WEEKDAY_SHORT = ["ne", "po", "út", "st", "čt", "pá", "so"];
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T12:00:00Z`) + days * 86400_000);
const dateLabel = (d: Date) => `${WEEKDAY_SHORT[d.getUTCDay()]} ${d.getUTCDate()}. ${d.getUTCMonth() + 1}.`;

/** Verb agreeing with the count: "zbývá 1 den", "zbývají 2 dny", "zbývá 9 dní". */
export const remainingVerb = (n: number) => (n >= 2 && n <= 4 ? "zbývají" : "zbývá");

/** Weeks shown from today's on; a later exam's week follows after a gap. */
const WEEKS_AHEAD = 5;
const WEEKDAY_HEAD = ["po", "út", "st", "čt", "pá", "so", "ne"];
const keyOf = (d: Date) => d.toISOString().slice(0, 10);
/** Monday 0 … Sunday 6. */
const weekday = (key: string) => (shift(key, 0).getUTCDay() + 6) % 7;

type Day = { key: string; kind: "none" | "past" | "today" | "future" | "exam"; answers: number };

export function ExamPath({ answersByDay, examDate, now }: { answersByDay: Record<string, number>; examDate: string; now: Date }) {
  const today = dayKey(now);
  const daysLeft = dayDiff(today, examDate);
  if (daysLeft <= 0) return null;

  const studied = Object.keys(answersByDay).filter((k) => answersByDay[k] > 0 && dayDiff(k, today) >= 0 && dayDiff(k, today) < 14);
  const startAgo = studied.length ? Math.max(...studied.map((k) => dayDiff(k, today))) : 0;
  const max = Math.max(12, ...studied.map((k) => answersByDay[k]));
  const size = (a: number) => Math.round(6 + 8 * Math.sqrt(a / max));

  // A small calendar, a week a row: from the week of her first study day of the last 14 to the exam's week.
  const first = keyOf(shift(today, -startAgo));
  const monday = keyOf(shift(first, -weekday(first)));
  const weekOf = (key: string) => Math.floor(dayDiff(monday, key) / 7);
  const examWeek = weekOf(examDate);
  const examDay = weekday(examDate);
  const gap = examWeek - weekOf(today) > WEEKS_AHEAD;
  const shown = gap ? [...Array(weekOf(today) + WEEKS_AHEAD).keys(), examWeek] : [...Array(examWeek + 1).keys()];
  const weeks = shown.map((w) =>
    Array.from({ length: 7 }, (_, d): Day => {
      const key = keyOf(shift(monday, w * 7 + d));
      const kind =
        dayDiff(first, key) < 0 || dayDiff(key, examDate) < 0
          ? "none"
          : key === examDate
            ? "exam"
            : key === today
              ? "today"
              : dayDiff(key, today) > 0
                ? "past"
                : "future";
      return { key, kind, answers: answersByDay[key] ?? 0 };
    }),
  );

  return (
    <section aria-labelledby="cesta" className="flex flex-col gap-3">
      <h2 id="cesta" className="text-[14.5px] font-normal text-muted lg:text-[15px]">
        Do zkoušky {remainingVerb(daysLeft)}{" "}
        <strong className="font-semibold text-sage-700">{plural(daysLeft, "den", "dny", "dní")}</strong>
      </h2>
      {/* Seven 20 px columns, each mark in the middle of its column: spread across the width on a phone (Monday's at
          the left edge, Sunday's at the right), close together beside the map on a wide screen; pulled 3 px out on
          both sides so the marks line up with the text. */}
      <div
        aria-hidden
        className="-mx-[3px] grid max-w-[460px] grid-cols-[repeat(7,20px)] justify-between gap-y-[5px] lg:w-max lg:max-w-none lg:justify-start lg:gap-x-[5px]"
      >
        {WEEKDAY_HEAD.map((w, d) => (
          <span key={w} className={`text-center text-[11px] leading-4 ${d === weekday(today) ? "font-semibold text-ink" : "text-faint"}`}>
            {w}
          </span>
        ))}
        {weeks.map((days, i) => (
          <Fragment key={days[0].key}>
            {gap && i === weeks.length - 1 && <span className="col-span-7 text-center text-[13px] leading-3 text-faint">⋮</span>}
            {days.map((c) => (
              <span key={c.key} data-day={c.kind === "none" ? undefined : c.key} className="flex h-5 items-center justify-center">
                {c.kind === "past" &&
                  (c.answers ? (
                    <span className="block rounded-full bg-sage-500" style={{ width: size(c.answers), height: size(c.answers) }} />
                  ) : (
                    <span className="block h-1 w-1 rounded-full bg-line-strong" />
                  ))}
                {c.kind === "today" && (
                  <span className="block h-[13px] w-[13px] rounded-full bg-sage-700 shadow-[0_0_0_3px_var(--color-paper),0_0_0_4.5px_var(--color-sage-200)]" />
                )}
                {c.kind === "future" && <span className="block h-[7px] w-[7px] rounded-full border-[1.5px] border-line-strong" />}
                {c.kind === "exam" && <span className="block h-[11px] w-[11px] rotate-45 rounded-[2px] bg-ink" />}
              </span>
            ))}
          </Fragment>
        ))}
        {/* under the exam: its label, centred on it (kept inside at the edges) */}
        <span
          className={`-mt-0.5 flex text-[12px] leading-4 whitespace-nowrap text-ink ${examDay === 0 ? "justify-start" : examDay === 6 ? "justify-end" : "justify-center"}`}
          style={{ gridColumnStart: examDay + 1 }}
        >
          zkouška
        </span>
      </div>
      <p className="sr-only">
        Zkouška {dateLabel(shift(examDate, 0))}. Za posledních {startAgo + 1} {plural(startAgo + 1, "den", "dny", "dní", false)} jsi studovala{" "}
        {plural(studied.length, "den", "dny", "dní")}.
      </p>
    </section>
  );
}

/** Square colours by status (CSS colours, so today's dot can be drawn on top of any of them). */
const FILL: Record<PointStatus, string> = {
  solid: "var(--color-sage-600)",
  learning: "var(--color-sage-200)",
  weak: "var(--color-amber-600)",
  new: "#e3ded2",
};
const ORDER: PointStatus[] = ["solid", "learning", "weak", "new"];
const LEGEND_LABEL: Record<PointStatus, string> = {
  solid: statusMeta.solid.label.toLowerCase(),
  learning: statusMeta.learning.label.toLowerCase(),
  weak: "opakovat",
  new: "zatím ne",
};
const freshFill = (status: PointStatus) => `radial-gradient(circle, var(--color-sage-700) 0 1.6px, ${FILL[status]} 2.1px)`;

export function KnowledgeMap({ points, states, now }: { points: PointWithTopic[]; states: Map<string, PointState>; now: Date }) {
  const today = dayKey(now);
  const beds = new Map<string, { id: string; status: PointStatus; fresh: boolean }[]>();
  const counts: Record<PointStatus, number> = { solid: 0, learning: 0, weak: 0, new: 0 };
  for (const p of points) {
    if (p.tier === "C") continue;
    const st = states.get(p.id);
    const status = pointStatus(st, p);
    counts[status]++;
    const bed = beds.get(p.topicId) ?? [];
    bed.push({ id: p.id, status, fresh: !!st?.introducedAt && dayKey(st.introducedAt) === today });
    beds.set(p.topicId, bed);
  }
  let freshIndex = 0;
  const blocks = [...beds.entries()].map(([topicId, cells]) => {
    const sorted = [...cells].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
    const seen = cells.filter((c) => c.status !== "new").length;
    return { topicId, title: `${topicsById.get(topicId)?.title ?? topicId}: ${seen} z ${cells.length}`, cells: sorted };
  });
  const fresh = blocks.reduce((n, b) => n + b.cells.filter((c) => c.fresh).length, 0);
  const label =
    `Mapa poznatků po tématech: ${counts.solid} ${LEGEND_LABEL.solid}, ${counts.learning} ${LEGEND_LABEL.learning}, ` +
    `${counts.weak} k opakování, ${counts.new} zatím neprobráno` +
    (fresh ? `; z toho ${fresh} dnes ${plural(fresh, "nový", "nové", "nových", false)}.` : ".");

  return (
    <div className="flex flex-col gap-3.5">
      <div role="img" aria-label={label} className="flex flex-wrap items-start gap-2.5 sm:gap-x-3.5 sm:gap-y-3">
        {blocks.map((b) => (
          <span key={b.topicId} title={b.title} className="grid auto-cols-[7px] grid-flow-col grid-rows-[repeat(4,7px)] gap-[2px] sm:auto-cols-[8px] sm:grid-rows-[repeat(4,8px)]">
            {b.cells.map((c) => {
              const style: CSSProperties = { background: c.fresh ? freshFill(c.status) : FILL[c.status] };
              if (c.fresh) style.animationDelay = `${250 + freshIndex++ * 70}ms`;
              return <span key={c.id} className={c.fresh ? "rounded-[2px] animate-sprout" : "rounded-[2px]"} style={style} />;
            })}
          </span>
        ))}
      </div>
      <div aria-hidden className="flex flex-col gap-2 text-[12.5px] text-faint sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6 sm:text-[13px]">
        <span className="grid grid-cols-[repeat(2,max-content)] gap-x-6 gap-y-1.5 sm:flex sm:flex-wrap sm:gap-x-4">
          {ORDER.map((s) => (
            <span key={s} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 flex-none rounded-[2px] sm:h-[9px] sm:w-[9px]" style={{ background: FILL[s] }} />
              {counts[s]} {LEGEND_LABEL[s]}
            </span>
          ))}
        </span>
        {fresh > 0 && (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 flex-none rounded-[2px] sm:h-[9px] sm:w-[9px]" style={{ background: freshFill("learning") }} />z toho {fresh} dnes{" "}
            {plural(fresh, "nový", "nové", "nových", false)}
          </span>
        )}
      </div>
    </div>
  );
}
