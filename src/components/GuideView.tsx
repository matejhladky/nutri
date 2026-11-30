"use client";
/**
 * Her "Jak na to do soboty" page (/jak-na-to, in the menu until the exam): where she stands right now (key points met,
 * where they are missing), her own advice, and the days left to the exam. Opening it is reported for the admin
 * overview, with where she came from (her notice's link or the menu).
 */
import { useEffect, useMemo, useState } from "react";
import { useStudy } from "@/client/store";
import type { PointWithTopic } from "@/content/schema";
import { addDays, dayKey } from "@/engine/time";
import { REVIEW_DAYS } from "@/engine/planner";
import type { PointState } from "@/engine/types";
import { content } from "@/lib/content";
import { zOrZe } from "@/lib/format";
import type { Guide } from "@/lib/guide";
import { newsContext, text, type NewsContext } from "@/lib/news";
import { RichText } from "./RichText";

const WEEKDAY_SHORT = ["ne", "po", "út", "st", "čt", "pá", "so"];

export function GuideView({ guide, from }: { guide: Guide; from: "novinka" | "menu" }) {
  const { learner, points, states, answersByDay, buddy, track } = useStudy();
  const now = useMemo(() => new Date(), []);
  const ctx = useMemo(
    () => newsContext({ points, states, answersByDay, buddy, examDate: learner.examDate, now }),
    [points, states, answersByDay, buddy, learner.examDate, now],
  );
  useEffect(() => track("guide-opened", from), [from, track]);
  const paragraph = "max-w-[62ch] text-[16px] leading-relaxed text-ink/85";

  return (
    <article className="flex flex-col gap-9 animate-rise lg:mx-auto lg:w-full lg:max-w-2xl lg:gap-10">
      <header className="flex flex-col gap-3">
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight lg:text-[34px]">{guide.title}</h1>
        <RichText text={text(guide.lead, ctx)} paragraphClassName="font-serif text-[19px] leading-snug text-ink/90 lg:text-[21px]" />
      </header>

      <KeyCoverage points={points} states={states} ctx={ctx} />

      {guide.sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-2.5">
          <h2 className="text-[17px] font-semibold">{s.heading}</h2>
          {s.paragraphs.map((p, i) => (
            <RichText key={i} text={text(p, ctx)} className="gap-2.5" paragraphClassName={paragraph} />
          ))}
        </section>
      ))}

      <ExamSchedule examDate={learner.examDate} now={now} />

      {guide.more && (
        <section aria-labelledby="pro-zajimavost" className="mt-6 flex flex-col gap-3">
          {/* A clear break: what follows is background, not something to do. */}
          <div className="mb-3 flex items-center gap-4">
            <span aria-hidden className="h-[1.5px] flex-1 bg-line-strong" />
            <span className="text-[14px] font-semibold text-faint">{guide.more.label}</span>
            <span aria-hidden className="h-[1.5px] flex-1 bg-line-strong" />
          </div>
          <h2 id="pro-zajimavost" className="text-[19px] font-semibold lg:text-[20px]">
            {guide.more.heading}
          </h2>
          {guide.more.paragraphs.map((p, i) => (
            <RichText key={i} text={text(p, ctx)} className="gap-2.5" paragraphClassName={paragraph} />
          ))}
        </section>
      )}
    </article>
  );
}

const ROWS_FIRST = 6;

/** Key points met overall, and the topics where most are still missing. */
function KeyCoverage({ points, states, ctx }: { points: PointWithTopic[]; states: Map<string, PointState>; ctx: NewsContext }) {
  const [all, setAll] = useState(false);
  const rows = content.topics
    .map((t) => {
      const key = points.filter((p) => p.topicId === t.id && p.tier === "A");
      const seen = key.filter((p) => states.get(p.id)?.introducedAt).length;
      return { t, total: key.length, seen, missing: key.length - seen };
    })
    .filter((r) => r.missing > 0)
    // The exam asks for at least half of every area: the largest share missing first, then the most missing.
    .sort((a, b) => b.missing / b.total - a.missing / a.total || b.missing - a.missing || a.t.order - b.t.order);
  const met = ctx.keyTotal - ctx.keyLeft;
  const shown = all ? rows : rows.slice(0, ROWS_FIRST);
  return (
    <section aria-labelledby="kde-jsi" className="flex flex-col gap-4 rounded-[18px] bg-sage-50 px-5 py-5 lg:px-7 lg:py-6">
      <h2 id="kde-jsi" className="text-[14.5px] font-semibold text-sage-700">
        Kde jsi teď
      </h2>
      <p className="font-serif text-[21px] leading-snug lg:text-[23px]">
        Klíčových poznatků máš za sebou <strong className="font-semibold text-sage-700">{met}</strong> {zOrZe(ctx.keyTotal)} {ctx.keyTotal}.
      </p>
      <div role="img" aria-label={`Klíčové poznatky: ${met} ${zOrZe(ctx.keyTotal)} ${ctx.keyTotal}`} className="h-2 overflow-hidden rounded-full bg-sage-200/60">
        <div className="h-full rounded-full bg-sage-600" style={{ width: `${ctx.keyTotal ? (met / ctx.keyTotal) * 100 : 0}%` }} />
      </div>
      {rows.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="text-[14.5px] text-muted">Kde ti jich chybí nejvíc:</p>
          <ul>
            {shown.map((r) => (
              <li key={r.t.id} className="flex flex-col gap-1.5 border-b border-sage-200/70 py-2.5 last:border-b-0">
                <span className="flex items-baseline justify-between gap-4">
                  <span className="text-[15.5px] leading-snug">{r.t.title}</span>
                  <span className="shrink-0 text-[14px] text-clay-600 tabular-nums">
                    chybí {r.missing} {zOrZe(r.total)} {r.total}
                  </span>
                </span>
                <span aria-hidden className="h-1 overflow-hidden rounded-full bg-sage-200/60">
                  <span className="block h-full rounded-full bg-sage-500" style={{ width: `${(r.seen / r.total) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
          {rows.length > ROWS_FIRST && (
            <button type="button" onClick={() => setAll((a) => !a)} className="mt-1 self-start text-[14.5px] font-semibold text-sage-700 hover:underline">
              {all ? "Ukázat méně" : `Všechna témata (${rows.length})`}
            </button>
          )}
        </div>
      ) : (
        <p className="text-[15px] text-muted">Všechny klíčové poznatky už máš za sebou.</p>
      )}
    </section>
  );
}

/** The days left: new material, then the review day(s) (REVIEW_DAYS), then the exam. */
function ExamSchedule({ examDate, now }: { examDate: string; now: Date }) {
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
  const today = day(dayKey(now));
  const exam = day(examDate);
  const lastNew = addDays(exam, -(REVIEW_DAYS + 1));
  const firstReview = addDays(exam, -REVIEW_DAYS);
  const lastReview = addDays(exam, -1);
  const fmt = (d: Date) => `${WEEKDAY_SHORT[d.getUTCDay()]} ${d.getUTCDate()}. ${d.getUTCMonth() + 1}.`;
  const span = (a: Date, b: Date) => (a < b ? `${fmt(a)} – ${fmt(b)}` : fmt(a));
  const rows: { when: string; what: string; current: boolean }[] = [];
  if (today <= lastNew) rows.push({ when: span(today, lastNew), what: "Plán a nové klíčové poznatky", current: true });
  const reviewFrom = today > firstReview ? today : firstReview;
  if (reviewFrom <= lastReview) rows.push({ when: span(reviewFrom, lastReview), what: "Hlavně opakování a nejslabší místa", current: today >= firstReview });
  rows.push({ when: fmt(exam), what: "Zkouška", current: today >= exam });
  return (
    <section aria-labelledby="do-zkousky" className="flex flex-col gap-3">
      <h2 id="do-zkousky" className="text-[17px] font-semibold">
        Do zkoušky
      </h2>
      <ol className="flex flex-col">
        {rows.map((r) => (
          <li key={r.what} className="grid grid-cols-[18px_minmax(0,9.5rem)_minmax(0,1fr)] items-baseline gap-x-3 border-b border-line py-3 last:border-b-0">
            <span aria-hidden className={`h-2.5 w-2.5 self-center rounded-full ${r.current ? "bg-sage-600" : "border-[1.5px] border-line-strong"}`} />
            <span className={`text-[15px] tabular-nums ${r.current ? "font-semibold text-ink" : "text-muted"}`}>{r.when}</span>
            <span className={`text-[15px] ${r.current ? "text-ink" : "text-muted"}`}>{r.what}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
