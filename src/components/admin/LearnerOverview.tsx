"use client";
/** One learner, read-only: the same calculations and pictures she sees, written about her instead of to her. */
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import type { PointWithTopic } from "@/content/schema";
import { dayDiff, dayKey } from "@/engine/time";
import type { PointState } from "@/engine/types";
import { content, pointsById, visiblePoints } from "@/lib/content";
import { czDayWithWeekday, zOrZe } from "@/lib/format";
import { newsContext, newsFor, pendingNews, startedAt, text } from "@/lib/news";
import type { ActivityKind } from "@/lib/activity";
import type { LearnerOverviewData } from "@/server/admin";
import { ActivitySection, CompetencyGroups, corePoints, countStatuses, StatusOverview, StatusRow, WeakList } from "../Progress";
import { ExamPath } from "../TodayVisuals";
import { ProfileFrame } from "./ProfileFrame";
import { guideFor } from "@/lib/guide";

const explorerHref = (p: PointWithTopic) => `/admin/obsah/${p.topicId}#${p.id}`;

/** Scheduled reviews by when they fall due (FSRS due dates of points she has met). */
function dueBuckets(points: PointWithTopic[], states: Map<string, PointState>, now: Date) {
  const today = dayKey(now);
  const b = { today: 0, tomorrow: 0, week: 0 };
  for (const p of points) {
    const due = states.get(p.id)?.card?.dueAt;
    if (!due) continue;
    const d = dayDiff(today, dayKey(due));
    if (d <= 0) b.today++;
    else if (d === 1) b.tomorrow++;
    else if (d < 7) b.week++;
  }
  return b;
}

export function LearnerOverview({ data }: { data: LearnerOverviewData }) {
  const now = useMemo(() => new Date(data.now), [data.now]);
  const states = useMemo(() => new Map(Object.entries(data.states)), [data.states]);
  // What she studies from: the bank minus items she reported (and that are not resolved yet).
  const points = useMemo(() => visiblePoints(data.reports.filter((r) => !r.resolved)), [data.reports]);
  const core = corePoints(points);
  const due = dueBuckets(points, states, now);
  const key = core.filter((p) => p.tier === "A");
  const met = (ps: PointWithTopic[]) => ps.filter((p) => states.get(p.id)?.introducedAt).length;
  // Days the plan was finished: reported by her app, or (before that existed) answers given after the plan was done.
  const planDone = new Set([
    ...data.activity.filter((a) => a.kind === "plan-done").map((a) => a.ref),
    ...Object.entries(data.extraByDay)
      .filter(([, n]) => n > 0)
      .map(([d]) => d),
  ]);

  return (
    <div className="flex flex-col gap-12 animate-rise">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[30px] font-semibold tracking-tight lg:text-[36px]">{data.label}</h1>
        <p className="text-muted">
          Zkouška {czDayWithWeekday(data.examDate)}, plán {data.settings.dailyMinutes} minut denně
        </p>
      </header>

      <section aria-labelledby="profil" className="grid gap-10 lg:grid-cols-[402px_minmax(0,1fr)] lg:gap-14">
        <div className="flex flex-col gap-3">
          <h2 id="profil" className="text-[15.5px] text-muted">
            Co teď vidí na Dnes
          </h2>
          <ProfileFrame src={`/admin/profil/${data.id}`} title={`Dnes – ${data.label}`} />
        </div>
        <div className="flex flex-col gap-10 lg:pt-11">
          <NewsStatus data={data} points={points} states={states} now={now} />
          <AppActivity data={data} states={states} now={now} />
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-14">
        <ExamPath answersByDay={data.answersByDay} examDate={data.examDate} now={now} />
        <section aria-labelledby="opakovani" className="flex flex-col gap-4">
          <h2 id="opakovani" className="text-[15.5px] text-muted">
            Naplánovaná opakování
          </h2>
          <dl className="grid grid-cols-3 gap-4">
            {[
              ["dnes", due.today],
              ["zítra", due.tomorrow],
              ["do týdne", due.week],
            ].map(([label, n]) => (
              <div key={label} className="flex flex-col-reverse gap-0.5">
                <dt className="text-[13.5px] text-faint">{label}</dt>
                <dd className="font-serif text-[28px] leading-none text-sage-700 tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="flex flex-col gap-3">
        <ActivitySection points={points} states={states} answersByDay={data.answersByDay} now={now} self={false} planDone={planDone} />
        <p className="text-[13.5px] text-faint">✓ plán splněný (podle odpovědí nad plán; od 29. 11. hlásí aplikace i přímo)</p>
      </div>
      <div className="flex flex-col gap-4">
        <StatusOverview counts={countStatuses(core, states)} />
        <p className="text-[15.5px] text-muted">
          Klíčové poznatky: <strong className="font-semibold text-sage-700 tabular-nums">{met(key)}</strong> {zOrZe(key.length)} {key.length} probraných
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-x-14">
        <WeakList core={core} states={states} limit={8} hrefOf={explorerHref} />
        <Reports reports={data.reports} />
      </div>

      <CompetencyGroups core={core} states={states} />

      <section>
        <h2 className="mb-1 text-[15px] font-semibold text-muted">Témata</h2>
        <ul className="grid lg:grid-cols-2 lg:gap-x-14">
          {content.topics.map((t) => (
            <StatusRow
              key={t.id}
              title={t.title}
              href={`/admin/obsah/${t.id}`}
              ps={core.filter((p) => p.topicId === t.id)}
              states={states}
              note={`klíčové ${met(key.filter((p) => p.topicId === t.id))}/${key.filter((p) => p.topicId === t.id).length}`}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}

function Reports({ reports }: { reports: LearnerOverviewData["reports"] }) {
  return (
    <section>
      <h2 className="mb-1 text-[15px] font-semibold text-muted">Nahlášené otázky</h2>
      {!reports.length ? (
        <p className="border-b border-line py-3 text-[15px] text-faint">Zatím nic nenahlásila.</p>
      ) : (
        <ul>
          {reports.map((r) => {
            const p = pointsById.get(r.pointId);
            const ex = r.exerciseId ? p?.exercises.find((e) => e.id === r.exerciseId) : undefined;
            const d = new Date(r.createdAt);
            return (
              <li key={r.id} className="flex flex-col gap-1 border-b border-line py-3">
                <span className="flex items-baseline justify-between gap-4">
                  {p ? (
                    <Link href={ex ? `/admin/nahled/${p.id}/${ex.id}` : explorerHref(p)} className="text-[16px] leading-snug hover:text-sage-700">
                      {p.title}
                    </Link>
                  ) : (
                    <span className="text-[16px] text-faint">{r.pointId}</span>
                  )}
                  <span className="shrink-0 text-[13.5px] text-faint tabular-nums">
                    {r.resolved ? "vyřešeno, " : ""}
                    {d.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", timeZone: "Europe/Prague" })}
                  </span>
                </span>
                {ex && <span className="line-clamp-2 text-[14px] text-muted">{ex.prompt}</span>}
                {r.message && <span className="font-serif text-[15px] italic text-ink/80">„{r.message}“</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const TZ = "Europe/Prague";
const calendarDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
/** "dnes 9:14", "včera 22:41", "čt 26. 11. 18:03" (Prague time). */
function when(iso: string, now: Date): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("cs-CZ", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  const ago = dayDiff(calendarDay(d), calendarDay(now));
  const day =
    ago === 0 ? "dnes" : ago === 1 ? "včera" : new Intl.DateTimeFormat("cs-CZ", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric" }).format(d);
  return `${day} ${time}`;
}
const times = (n: number) => (n > 1 ? ` (${n}×)` : "");

/** Each notice meant for her: is it on her Dnes now, did she see it, follow its link, close it. */
function NewsStatus({ data, points, states, now }: { data: LearnerOverviewData; points: PointWithTopic[]; states: Map<string, PointState>; now: Date }) {
  const items = [...newsFor(data.id)].sort((a, b) => b.date.localeCompare(a.date));
  const seen = data.settings.seenNews ?? [];
  const since = startedAt(states);
  const showing = pendingNews(items, seen, since);
  const ctx = newsContext({ points, states, answersByDay: data.answersByDay, buddy: null, examDate: data.examDate, now });
  const act = (kind: ActivityKind, ref: string) => data.activity.find((a) => a.kind === kind && a.ref === ref);
  return (
    <section aria-labelledby="novinky" className="flex flex-col gap-1">
      <h2 id="novinky" className="text-[15px] font-semibold text-muted">
        Novinky
      </h2>
      <ul>
        {items.map((n) => {
          const shown = act("news-shown", n.id);
          const followed = n.link ? act("guide-opened", "novinka") : undefined;
          const closed = act("news-dismissed", n.id);
          const dismissed = seen.includes(n.id);
          const tooEarly = !!since && n.date < since.slice(0, 10);
          const state = showing?.id === n.id
            ? { label: "Teď ji má na Dnes", cls: "bg-clay-50 text-clay-600" }
            : dismissed
              ? { label: "Zavřená", cls: "bg-sage-50 text-sage-700" }
              : tooEarly || !since
                ? { label: since ? "Pro ni neplatí" : "Ještě nezačala studovat", cls: "bg-ink/[0.05] text-faint" }
                : { label: "Čeká na řadu", cls: "bg-ink/[0.05] text-muted" };
          return (
            <li key={n.id} className="flex flex-col gap-1.5 border-b border-line py-3.5">
              <span className="flex items-baseline justify-between gap-4">
                <span className="text-[16px] leading-snug font-medium">{text(n.title, ctx)}</span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${state.cls}`}>{state.label}</span>
              </span>
              <span className="text-[14px] text-faint tabular-nums">
                {n.learners ? "jen pro ni" : "pro obě"}, {n.date.split("-").reverse().map(Number).slice(0, 2).join(". ")}.
              </span>
              <ul className="flex flex-col gap-0.5 text-[14.5px] text-muted">
                <li>
                  {shown
                    ? `Viděla ${when(shown.firstAt, now)}${shown.count > 1 ? `, naposledy ${when(shown.lastAt, now)}${times(shown.count)}` : ""}`
                    : dismissed
                      ? "Viděla ji dřív, než se to začalo zaznamenávat"
                      : "Zatím ji neviděla"}
                </li>
                {n.link && (
                  <li>
                    {followed
                      ? `Odkaz „${n.link.label}“ otevřela ${when(followed.firstAt, now)}${times(followed.count)}`
                      : `Odkaz „${n.link.label}“ zatím neotevřela`}
                  </li>
                )}
                {closed && <li>Zavřela {when(closed.lastAt, now)}</li>}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const PACE_LABEL: Record<string, string> = {
  choice: "výběr z možností",
  reveal: "vybavení",
  explain: "vysvětlení",
  numeric: "výpočet",
  case: "modelový případ",
  intro: "výklad",
};
const duration = (min: number) => {
  const s = Math.round(min * 60);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
};

/** When she was last in the app, her "Jak na to" page, her last answer, and her measured pace. */
function AppActivity({ data, states, now }: { data: LearnerOverviewData; states: Map<string, PointState>; now: Date }) {
  const open = data.activity.find((a) => a.kind === "open");
  const guide = guideFor(data.id);
  const guideRows = data.activity.filter((a) => a.kind === "guide-opened");
  const guideTimes = guideRows.reduce((n, a) => n + a.count, 0);
  const guideLast = guideRows.reduce<string | null>((x, a) => (!x || a.lastAt > x ? a.lastAt : x), null);
  const fromNotice = guideRows.find((a) => a.ref === "novinka")?.count ?? 0;
  let last: string | null = null;
  for (const st of states.values()) if (st.lastAnsweredAt && (!last || st.lastAnsweredAt > last)) last = st.lastAnsweredAt;
  const pace = Object.keys(PACE_LABEL)
    .filter((k) => typeof data.timing[k as keyof typeof data.timing] === "number")
    .map((k) => `${PACE_LABEL[k]} ${duration(data.timing[k as keyof typeof data.timing] as number)}`);
  const rows: [string, ReactNode][] = [
    ["Naposledy v aplikaci", open ? `${when(open.lastAt, now)}${times(open.count)}` : "zatím nezaznamenáno (sleduje se od 29. 11.)"],
  ];
  if (guide)
    rows.push([
      guide.title,
      <span key="g" className="flex flex-wrap items-baseline justify-end gap-x-3">
        <span>
          {guideLast
            ? `otevřela ${guideTimes}×, naposledy ${when(guideLast, now)}${fromNotice ? ` (z novinky ${fromNotice}×)` : ""}`
            : "zatím neotevřela"}
        </span>
        <a href={`/admin/profil/${data.id}/jak-na-to`} target="_blank" rel="noreferrer" className="text-[14px] font-semibold text-sage-700 hover:underline">
          Náhled
        </a>
      </span>,
    ]);
  rows.push(
    ["Poslední odpověď", last ? when(last, now) : "zatím žádná"],
    ["Tempo (medián)", pace.length ? pace.join(", ") : "zatím málo dat"],
  );
  if (data.timing.successRate !== undefined) rows.push(["Úspěšnost opakování", `${Math.round(data.timing.successRate * 100)} %`]);
  return (
    <section aria-labelledby="v-aplikaci" className="flex flex-col gap-1">
      <h2 id="v-aplikaci" className="text-[15px] font-semibold text-muted">
        V aplikaci
      </h2>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 border-b border-line py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
            <dt className="shrink-0 text-[14.5px] text-faint">{k}</dt>
            <dd className="text-[15px] sm:text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
