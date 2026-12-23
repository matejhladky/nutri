# Architecture & decisions

## Overview

```
materials/skrpita.pdf ──pnpm extract──▶ source/pages/NNN.txt (gitignored)
                                               │ (authoring + anchor check)
content/criteria.yaml, content/topics/*.yaml ──pnpm content:build──▶ src/generated/content.json + reports/coverage.md
                                                                          │ (bundled into the app)
Browser: planner + evaluate + scheduler (same pure engine) ──events──▶ server ──▶ Postgres (events = source of truth)
```

- **Stack:** Next.js 16 (App Router, TS), Tailwind 4, ts-fsrs 6 (FSRS-7), zod 4, Postgres (Neon in production,
  embedded PGlite locally), Vitest, Playwright.
- **Content is static and versioned** in the repo, bundled into the client; the database stores only learner data.

## App structure

- **Planning runs in the browser.** The client holds content + point states, runs `planner`/`evaluate`/`scheduler`
  locally (instant, works offline) and records events. The server stores events and rebuilds point state with the same
  reducer — authoritative on the next sync.
- **Outbox** (`src/client/outbox.ts`): every event is written to localStorage first, then POSTed (batches, idempotent
  ids); retried every 15 s and on `online`. On load, unconfirmed events are re-applied on top of server state.
- **Session persistence** (`src/client/session.ts`): current card incl. seed (numeric parameters, option order) and the
  session history survive reloads; a new study day starts a new session. The recorded answer (`current.answer`) and a
  case's finished steps (`current.caseSteps`) are saved synchronously with the event, so a reload shows the feedback
  (never the unanswered card) and resumes a case at the same step. A card is graded at most once (session guard +
  once-only recorder).
- **Server** (`src/server/`): `db.ts` tiny SQL adapter (Neon HTTP if `DATABASE_URL`, else PGlite in `PGLITE_DIR`;
  idempotent `CREATE TABLE IF NOT EXISTS`), `store.ts` (events, point_state, settings, reports), `session.ts` (auth).
  `point_state` writes are **version-checked with retry** (version read before events; a writer holding an older
  snapshot fails and retries), so concurrent submissions cannot leave a stale cache. `pnpm db:rebuild` replays all
  events. Events are validated **one by one**: invalid ones are returned as `rejected` and dropped by the client
  (kept in `nutri.rejected.v1`), so one bad event cannot block the queue; the client also skips unappliable queued
  events instead of failing to load.
  No ORM — four tables don't justify Drizzle + migrations tooling.
- **Two learners** (`l1` = Lucka, `l2` = Danča; `LEARNER_IDS` in `src/lib/learner.ts`), no accounts: each has her
  own passphrase (`LEARNER_n_PASSPHRASE`), greeting name and optional exam date (`src/server/learners.ts`). Danča's
  login was off from 2026-12-16 to 2026-12-18, between the two exam runs. Login → httpOnly cookie
  `<learner>.<exp>.HMAC(SESSION_SECRET, "<learner>.<exp>")`, 90 days; a learner without a passphrase cannot log in and
  her sessions stop working. `src/proxy.ts` redirects pages to `/login`; the `(app)` layout renders for the cookie's
  learner; every API route checks the session again (`authLearner`).
- **Isolation:** every row of learner data carries `learner_id` (`events`, `point_state` with key
  `(learner_id, point_id)`, `reports`; settings under `learner:<id>`) and every store query filters by it. Event ids
  stay globally unique, so a replayed id of another learner is ignored. Browser storage is per learner
  (`nutri.outbox.v1.<id>`, `nutri.session.v1.<id>`, `nutri.priprava.v1.<id>`); legacy unsuffixed keys are adopted by l1
  only. Every API call sends `x-nutri-learner`; the server answers 409 when it differs from the cookie (a tab still
  open for another learner) and the tab reloads as the current learner — its queued events wait for their owner.
  Login/logout are full page loads. Existing single-learner data migrates to `l1` on first start (`db.ts`, one atomic
  `DO` block under an advisory lock).
- **API:** `GET /api/state`, `POST /api/events`, `POST /api/settings`, `POST /api/reports`, `POST /api/activity`,
  `POST|PATCH /api/tutor`, `POST /api/login|logout`.
- **Activity** (Pokrok, Dnes): `GET /api/state` returns `answersByDay` — answer events (not intros) per study day for
  the last 14 days, this learner only; the client adds queued answers and counts live. "New points" = points whose
  `introducedAt` falls in the last 7 study days. No goals, streaks or estimates.
- **Admin** (`/admin`, `src/server/admin.ts`): own passphrase (`ADMIN_PASSPHRASE`), own cookie `nutri_admin` with token
  `admin.<exp>.<sig>` — never valid as a learner session and vice versa; the proxy and the admin layout both check it.
  Pages are server components that read learner data through `readOnly(db)` (refuses anything but one SELECT; stale
  caches are replayed in memory, not rewritten). The admin's only data of its own is the content review (below); it
  holds nothing of the learner's. The exercise preview renders the
  real cards inside `PreviewProvider` (empty in-memory store, `record` keeps nothing, reporting hidden, no requests).
  **Profile preview:** `/admin/profil/<learner>` (bare page, shown in an iframe on her overview so the phone layout is
  real) renders her actual Dnes — and `/admin/profil/<learner>/jak-na-to` her guide page — from `learnerSnapshot`
  (the same data `/api/state` returns, read-only) inside `SnapshotProvider`, under `inert`: no requests, nothing
  stored or tracked. Her overview also shows each notice's status, her last app open and last answer, her measured
  pace, key (tier A) points met overall and per topic, and ✓ under the days she finished the plan.
  **Greeter** ("Kočka dne", `src/lib/cats.ts` + `cats.json`), hidden since 2026-12-17 (`SHOW_GREETER`; `true` brings
  it back): "Ahoj Mari", and a random cat below it, at the top of each
  learner overview — the server picks it per page open, never the one in the `nutri_cat` cookie (shown last); it
  changes only with the next page open. 73 images in `public/admin/cats` (WebP ≤ 900 px, shown whole — memes keep
  their captions), so only an admin session loads them.
- **Content review** (`/admin/revize`, `/admin/pripominky`; `src/lib/review.ts` pure, `src/server/review.ts`): an item
  is a point's Výklad or one of its exercises (retired ones and points with nothing to ask are left out), keyed
  `point/exercise` with a hash of its content. `content/review-baseline.json` (`pnpm content:baseline`) holds the
  hashes the review started from. **Revize** queues every item that is new or changed against it, or changed since the
  reviewer last looked, and has no mark at its current version — labelled Nové / Upraveno / Upraveno po připomínce; a
  topic can also be browsed whole. Each item is the real card at the study screen's width, working as in the app
  (`PreviewProvider`; option order fixed per item, so the server and the browser render the same), with the controls
  below it; ← → or a swipe moves on. "V pořádku" or a note (tags + text + a snapshot of the item as it was) is a row
  in `content_review` — the admin's own table, through
  `POST/PATCH/DELETE /api/admin/review` (admin cookie; the hash must match the current content, else 409). Marking a
  changed item fine resolves the notes on its earlier versions (`resolved_by`, so undoing the mark reopens them).
  **Připomínky** lists notes new → handed over → resolved; "Zkopírovat pro Clauda" copies the new ones as plain text
  (item ids, topic › point, the question with ✓/✗ options, the note) and marks them handed over. `db:reset` leaves the
  table alone; `db:backup` includes it.
- **App activity** (`activity` table, `POST /api/activity`, `track()` in the client store): one row per learner, kind
  and reference with first/last time and a count — `open` (app loaded or brought back after 30 min), `news-shown`,
  `news-dismissed`, `guide-opened` (her guide page; ref `novinka` = via the notice, `menu`), `plan-done`
  (study day, after answering). Admin display only; the
  planner never reads it. Before 2026-11-29 "plan done" is inferred from answers over plan.
- **Notices and guide page** (`src/lib/news.ts`, `src/lib/guide.ts`): mechanisms kept, no entries since 2026-12-16 (the
  December ones are in git history). The comparison line with the other learner (`buddy`) was removed then.
- **Reports:** an open report hides that exercise (or the whole point if no exercise id) until resolved in the DB.
- **Tutor chat** ("Zeptat se", `src/server/tutor/`, `src/components/study/Tutor.tsx`): a chat about the point on screen,
  offered on the Výklad, on a point in Témata, and on a card once she has answered (never before). `TUTOR` = off
  (default) | admin (only the admin's preview, stored as learner `admin`) | on; off without a model. Model
  `claude-opus-5-5`, effort low, streamed; server-side refusal fallback on (`fallbacks: "default"`), a reply refused by
  the whole chain shows a neutral line. **Grounding:** the system prompt is built from the checked content only — the
  instructions with the course outline, the whole topic (every point's Výklad and note), the point with its questions
  and the course answers, related points from other topics, and what she just did (her option, the right one, her
  self-grade or ticked key points). For the exam the course answer counts; disputed points keep the three-part note;
  numbers only from the material; safety before the script in counselling. The three blocks go from most to least
  shared (prompt cache); a conversation keeps the context it was opened from (`tutor_conversations`), so every turn
  rebuilds the same prompt; only answered messages go back to the model (`tutor_messages.reply_to`, `stop_reason`).
  Limits: 1000 characters, 20 messages a conversation, 40 a learner in 24 hours. She can flag a reply; the admin reads
  her conversations (read-only) under her overview. `POST|PATCH /api/tutor` (learner, `authLearner`),
  `/api/admin/tutor` (admin try-out). Key: `ANTHROPIC_API_KEY` only, never another credential; always
  `api.anthropic.com` — the SDK would follow `ANTHROPIC_BASE_URL` and add `ANTHROPIC_CUSTOM_HEADERS`, which the owner's
  machine sets for Claude Code (a test checks the client ignores them). `pnpm tutor:eval`:
  ~40 questions → report.
- **Recall first and the correction** (R29): a single-answer question that stands without its options
  (`src/lib/recall.ts`) shows the question alone; her words from memory go with the answer (`recall` on a choice,
  `text` on a reveal). After an answer that needs it (`wantsCorrection` in `src/lib/tutor.ts`), the card opens its
  tutor conversation with the app's fixed request ("Oprav mi odpověď.", `{correction: true}`), stored with `auto`, hidden
  in the chat, counted apart (60 a day); the reply shows under the answer, and "Zeptat se" continues the same
  conversation. Whether a card may ask is fixed when it appears (`useRecorder().live`): not restored, not Revize.
- `cacheComponents` is **off**: every page is per-learner and dynamic; the static-shell model adds Suspense
  constraints without benefit here.
- **UI:** Czech, mobile-first, one card at a time; keyboard: Enter = confirm/next, Space = reveal, 1–4 = options /
  self-grade. Routes: `/` Dnes, `/studium[?tema=id][&navic=1]`, `/temata`, `/temata/[id]`, `/pokrok`, `/nastaveni`.

## Content model (two entities)

- **Topic** ≈ a script chapter (how she knows the material from lectures): title, chapter, page range, summary.
- **Point** (*poznatek*) — one atomic, testable idea: `kind` (fact/concept/comparison/procedure), `tier` (A/B/C),
  `status` (course / course-disputed / supplementary + `note`), `criteria` (first = primary), `source` (pages + ≤ 12-word
  anchor phrase that must appear on the page), `explanation` (Výklad, ≤ 80 words), optional `prereqs`, `confusableWith`,
  and 1–4 **exercises**.
- No separate learning-objective layer or concept graph: for ~500 points they duplicated each other.

### Exercise types (interaction types, not content styles)

| type | interaction | grading |
|---|---|---|
| `reveal` | think → reveal → *Nevěděla / S námahou / Věděla* | self-grade → Again / Hard / Good |
| `choice` | single or multiple selection, optional *Tipuji* | auto; guessed or hint → Hard; multi partial (no wrong picks) → Hard |
| `numeric` | typed number; parameters generated from a seed | `src/content/formulas.ts` computes answer + worked solution; tolerance |
| `explain` | answer aloud (typing optional; "Zkus zmínit N bodů") → judge key points one at a time ("Řekla jsem" / "Neřekla"; later points hidden) → missed points + model answer | all → Good, ≥ ½ → Hard, else Again |
| `case` | generated client → 2–8 steps (numeric / choice / explain / reveal), feedback after each step | step score (correct 1, partial ½): all → Good, ≥ ½ → Hard, else Again |

**Calculations without drill** (`src/engine/calc.ts`, 2026-11-25; learners: "formulas we don't need by heart keep
repeating"): every calculation shows its formula openly (`formulaText`, "Vzorec" box, no penalty); `hint` (counts as
help) is kept only where the hint is the fact being tested (recommended ranges, choosing the NEAT/PAL level, 4/4/9 kcal
and 4,2 kJ in the points that teach them). `PointState.solved` counts answers that solved each exercise (correct; for a
case also `calcOk` = every calculation step right). A solved calculation gives way to the point's other questions; a
solved case repeats "short": calculation steps appear worked out (`{type: "given"}`, not graded) and only the decisions
are asked; the planner budgets it at the asked share of a case. STATE_VERSION 4.

**Cases without calculations, each calculation type only once** (2026-11-30; learner: "the formulas are still there,
same as before"): a case counted as mastered only with EVERY calculation right in one go, so one slip (or a look at
Nápověda) brought the whole BMR → NEAT → TDEE → macros chain back. Now client cases never ask a calculation: every
calculation step comes worked out (`givenSteps`), only the decisions are asked and graded, and the planner budgets a
case at its decisions' share. Standalone calculations: the unit is the calculation type (`calcKey` = formula + unit,
21 in the bank) — right once anywhere, hint or not, and its standalone questions retire (`isRetired`); a point with
nothing but retired calculations is not scheduled (`nothingToAsk`; en.bmr-harris). Answers record the types they got
right (`StudyEvent.calcDone`, `calcDoneIn`); `PointState.calcDone` collects them per point, `masteredCalcs` over all
points. "Ukaž výpočet" on a standalone calculation shows it worked out with no penalty: an intro event marked
`shownWorked` (not an answer: no grade, card untouched; an older reducer ignores it, so a rollback stays safe) that
retires the exercise and its type. Answers saved before this (incl. case steps) are re-checked on the server when states are rebuilt
(`withCalcDone`: the saved response against today's calculation, same seed). STATE_VERSION 5; stale states are
rebuilt per learner in one go (3 queries) instead of point by point. No schema change.

**No calculations** (2026-12-17, the retake): standalone calculations are never picked (`isRetired`: every
`numeric` exercise), and a point with nothing else is never scheduled — not new, not due, not in topic practice
(`nothingToAsk`; en.bmr-harris). The mastered-type machinery (`masteredCalcs`) is gone; answers saved earlier keep
`calcDone` / `solved`, so old logs replay unchanged (no STATE_VERSION bump). The numeric exercises stay in the content
(stable ids) and the UI still renders them. Why: the written test that gates the exam is single-answer multiple choice;
the calculations were the most complained-about part (R10, R14) and the owner asked to drop them. The method in words
(`explain`) and the facts behind a formula (`choice`) stay; cases keep their worked-out numbers.

**Client cases** (`CaseView.tsx`, `instantiateCase`): numeric steps take formula inputs from the client params or from
earlier steps' *correct, displayed* results, so one slip doesn't spoil the rest and later prompts can say "BMR = {bmr}".
The case is recorded as one answer; each repetition is a new seed = a new client with the same procedure.

Partial multi-select = no wrong pick and ≥ half of the correct options. A hint in a case step caps that step at partial.
*Nevím* → Again everywhere. A hint caps the grade at Hard. No Easy grade (14-day horizon). Comparison, misconception and
scenario questions are written in these four forms; client cases will be sequences of them.

## Learner state

- **Events** (`intro`, `answer`) are append-only with client-generated UUIDs (idempotent submit). **Point state is a
  cache** rebuilt by `replay(events)`; the same reducer runs in the browser (optimistic) and on the server.
- **Scheduling unit = point**, not exercise. Exercises of a point rotate (least used, never the same twice in a row;
  recognition only for the very first retrieval, production afterwards). On a written-test point (`written`, set by the
  build: any criterion with method P) a single-answer multiple choice — the test's format — counts as used half as much
  as any other form: about twice as often, recall and explanation questions in between (2026-12-17). Fixing an
  exercise never loses progress.
- **First contact (ask-first policy):** facts and comparisons start with a question (*Nevím* is fine; feedback always
  shows the Výklad for a new point); concepts, procedures/calculations and client cases start with the explanation
  (worked example). A failed first question follows the normal learning steps.
- **Status** (`pointStatus`, Pokrok/Témata): *naučeno* (formerly "upevněno") = latest answer Good (unaided: no hint, not guessed), ≥ ~1 day
  after first exposure, review state, and — if the point has a recall/explanation/calculation exercise — at least one
  Good on such a production exercise. *Potřebuje opakovat* = last answer wrong / Nevím, or repeated lapses with a recent
  failure. *Rozpracováno* = the rest. The daily counter counts **answers**, not explanation cards. Events carry
  `exerciseType`; `STATE_VERSION` bumps rebuild cached states lazily.

## Scheduler (`src/engine/scheduler.ts`)

ts-fsrs `DefaultScheduler`: desired retention 0.9, learning steps `10m, 1d`, relearning `10m`, no fuzz,
`allowModelOverride: false` (otherwise FSRS-7 skips the steps and the first success jumps to ~5 days).
**Interval cap 7 days, not tied to the exam date** — capping to "days left" piled every review onto the final day in
simulation (360 reviews on day 14). A point due after the exam is already predicted ≥ 90 % recalled on exam day.

## Planner (`src/engine/planner.ts`)

1. Due learning steps — strictly when due. A just-introduced point is first retrieved after ≥ 3 other cards AND
   ≥ 2 min. Nothing is shown early: when nothing is due the session stops ("Pro tuhle chvíli hotovo", next time
   shown); `dailyPlan` reports `laterToday` / `nextLaterAt` separately from what is due now.
2. Due reviews (lowest retrievability first) interleaved with new points (≈ 1 new per k reviews).
3. New points: every prerequisite-ready point competes; score = `tier weight × (0.5 + uncovered fraction of primary
   criterion) × contrast × priority` (`src/engine/priority.ts`: written test ×3 — any criterion with method P, `written`
   set by the build; on top the retake's focus criteria 2a–2g, 1f, 1d ×1.25; safety ×1.5 — hand-tagged `safety: true`;
   model case ×1.5 (×3 / ×2.5 until 2026-12-17); foundation ×(1 + 0.06·dependants)). The same factor weighs due
   reviews (4.), so a short day keeps
   the written test's. With ×3 an ordinary oral key point (1 × 0.5–1.5) comes in among the written *extra* points
   (0.4 × 3 × 0.5–1.5) once their criterion is under way, so the oral and practical parts keep a share (simulated,
   60 min/day: ~70–80 % of the time on the written test, 179–184 of 186 key points, every safety point and case). Prerequisites inherit the score of what they unlock. Ranking for review:
   `reports/priority.md`. The uncovered fraction counts key points for a key point, and key + extra points for an extra
   point (2026-12-01): before, every extra point of a criterion whose key points were met scored the same, so extra
   points came in chapter order. Simulated from a state like Danča's on 30 Nov (4 days left, ~140 answers a day, two
   seeds): the thinnest written criterion went from 45 % seen (4a, below the 50 % pass line) to ≥ 63 %, with every key
   point still met. A stronger "below 50 % first" bonus was tried and dropped: it let extra points push out key points.
4. **Time budget in minutes.** Per-card minutes by exercise type (`DEFAULT_TIMING`, model estimates; replaced by her
   observed medians and review success rate from `/api/state` once enough answers exist). While new material remains
   (before the final review day(s), `REVIEW_DAYS`), 40 % of the daily minutes are reserved for new points; due reviews fill the rest by value per
   minute (priority × (1 − R) ÷ cost) — the rest is **deferred** (shown on Dnes, available via "continue"). Only at the
   start of the day does a too-small budget still get one review; once reviews are done, a spent budget means the
   review part of the goal is reached (fixed 2026-12-01: "one more" was picked after every answer, so "hotovo" came
   only when nothing at all was due).
   New target = min(pace, whole-day budget ÷ cost per new point); pace = remaining A+B ÷ (days left − REVIEW_DAYS); the
   final REVIEW_DAYS (= 1) day(s) only missing tier A, when time allows (`REVIEW_DAYS` in planner.ts drives every "new
   material until …" text too). 2 → 1 on 2026-11-29 (simulated over three seeds: a second review day bought ~1 key point
   of exam-day recall and cost ~15–25 supplementary ones; for a Friday exam new material now runs until Wednesday). Reviews already done today count against the budget, so targets stay stable.
   After **2 failures in one day** a point rests until tomorrow (no relearning loops).
5. Confusable partners (symmetric) are introduced close together (×1.2 when a partner is known); feedback contrasts them.
   Never two consecutive cards from the same topic when an alternative exists. Topic mode = same engine filtered to one
   topic, no daily cap, then extra practice on weakest points. While any key (tier A) point anywhere is unmet, topic
   mode introduces only the topic's key points and the unmet points they build on; its supplementary/extra points come
   once every key point has been met (the end screen says so).
6. Study day = 04:00–04:00 Europe/Prague.
7. After the goal, "continue" = new points, or (final review day(s) / nothing new left) a **sweep** of introduced points with
   the lowest predicted recall on exam morning (at similar recall tier A first, then written-test points: +0.05 / +0.1).
   Time budget counts a client case as ~3 min.
8. **Deliberate extra practice** (topic practice, sweep) is separate from scheduled retrieval: only points past their
   learning steps and not answered within the last hour. Practice answers are normal FSRS reviews (FSRS handles
   early reviews; measured effect on review-state cards is negligible).

**Simulation** (`pnpm simulate [days] [min] [accuracy] [--detail]`, `pnpm simulate matrix`): real bank, per-type
timing, learner-strength variants; reports minutes/day, tier-A / safety / case coverage and which objectives are
omitted. All outputs are **model estimates** (FSRS grading its own predictions), not observed learning.

## Content pipeline

Extraction and validation are deterministic; generation is authored in Claude Code sessions, so the committed YAML is
the reproducible artifact. Per batch: author from `source/pages` → `pnpm content:check` (schema, ids, references,
MCQ keys, numeric instantiation over 25 seeds, anchors on cited pages, prerequisite cycles) → independent verifier
subagent (`docs/content-verification.md`) → fix → commit. In-app "Nahlásit problém" (planned) hides a reported item
until reviewed.

## Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-11-22 | Compressed plan: usable loop ~day 2, syllabus ~day 5–6, library/progress thin and late | 2-week deadline |
| 2026-11-22 | Topic + Point model; 4 interaction types | simplest model covering written/oral/practical |
| 2026-11-22 | Schedule per point; event log as source of truth | sibling-card pile-up; safe content edits; replay |
| 2026-11-22 | FSRS-7, steps 10m/1d, no Easy, 7-day cap independent of exam | see Scheduler; simulation evidence |
| 2026-11-22 | Budget computed from start-of-day review load | otherwise finishing reviews unlocked extra new points |
| 2026-11-22 | Course method for calculations (BMR + NEAT coef + MET·kg·h + 10 % TEF; 1 kcal = 4.2 kJ) | exam follows the course |
| 2026-11-22 | Client-side planning + durable outbox; server replays events | instant UI, offline-tolerant, one source of truth |
| 2026-11-22 | Plain SQL adapter (PGlite/Neon) instead of Drizzle | 4 tables; zero-setup local DB |
| 2026-11-22 | Goal not reached while first retrievals / learning steps are owed | otherwise "done" appeared with loose ends |
| 2026-11-22 | Exam date hard-coded (2026-12-04), setting removed | confirmed by the user; one less thing to get wrong (since 2026-11-24 the default; per learner via env) |
| 2026-11-22 | Tier-A budget ≈ 210–230 points | simulation with 11 study days at 45 min/day |
| 2026-11-22 | Confusables: symmetric, contrast bonus ×1.2 in pickNew, "Nezaměň s" in feedback | discrimination between look-alike facts |
| 2026-11-22 | Planner: all prerequisite-ready points compete; prerequisites inherit dependants' priority | simulation: whole criteria were never reached |
| 2026-11-22 | Pre-exam sweep by predicted recall at the exam; case time weighted | last days = consolidation, honest minutes |
| 2026-11-22 | No early retrieval; extra practice only past learning steps and ≥ 1 h since last answer | reproduced immediate repeats; meaningful spacing over "never empty" |
| 2026-11-22 | Answered state + case steps in the stored session; version-checked cache writes; per-event validation | reproduced duplicate grading on reload, lost case work, stale-cache race, queue blocking |
| 2026-11-22 | Transparent priority (safety, case, foundation) instead of a binary "essential" set | review: safety/case points were starved; owner asked for a ranking |
| 2026-11-22 | Minutes-based budget, 40 % reserved for new, value-per-minute review selection, deferral | honest time model showed reviews crowding out coverage and overruns |
| 2026-11-22 | Max 2 failures per point per day; observed timing calibrates the model; STATE_VERSION lazy rebuild | relearning loops; simulated ≠ observed |
| 2026-11-23 | Ask-first for facts/comparisons; explanation-first for concepts/procedures/cases | pretesting with feedback vs worked-example effect; she attended the lectures |
| 2026-11-23 | "Upevněno" (now "Naučeno") requires unaided Good, spacing and production evidence; counter = answers | review: status overstated recognition/guessed/hinted answers |
| 2026-11-24 | Two fixed learners by passphrase; `learner_id` on every table; learner header + 409 for stale tabs | a second learner joined; smallest change that keeps the engine and UI as they are |
| 2026-11-22 | Client cases as one exercise type with chained steps, graded as a whole, scheduled per point | practical exam = flows, not single facts; reuses the 4 step UIs |
| 2026-11-29 | Topic practice: key points first while any key point is unmet | a learner studying whole topics (incl. supplementary) left three written-test criteria near zero; simulated: all key points by Monday instead of a few never |
| 2026-11-29 | Personal notices (`learners`, live numbers) linking to her own "Jak na to do soboty" page (`/jak-na-to`, `src/lib/guide.ts`; in the sidebar / bottom bar until the exam) + activity tracking + admin profile preview | tell each learner what her data shows; let the admin see what she sees and whether she read it |
| 2026-11-30 | Cases never ask calculations (worked out, decisions only); standalone calculations retire per type (formula + unit) after one right answer anywhere; past answers re-checked on rebuild; batch rebuild of stale states | whole-case all-or-nothing kept a calculation chain coming back after one slip; learner and owner: the calculations aren't needed and slow them down |
| 2026-11-30 | Exam date corrected to Sat 2026-12-05 (default `EXAM_DATE`; page "Jak na to do soboty") | the exam is on Saturday; new material now runs until Thursday, Friday is the review day — all texts derive from the date |
| 2026-11-29 | One review day before the exam instead of two (`REVIEW_DAYS` = 1): new material until Wednesday for a Friday exam | simulation: ~1 key point of recall for ~15–25 more supplementary points remembered |
| 2026-12-16 | Maintenance mode (`MAINTENANCE=1`): the proxy shows a sign for every page, closes logins, admin and API (401), clears session cookies; the sign forgets the app's browser data | after the exam: production must stay untouched while the data is reset and the retake version is built; answers queued in a browser must not reach the fresh database |
| 2026-12-21 | The admin area stays open in maintenance mode (only the learner's cookie is cleared) | the owner reviews the content revision in Revize, on the phone, while she waits for the finished version; the admin writes only its own table |
| 2026-12-16 | Back to one learner; all study data reset (`pnpm db:reset`; backup first, reports kept); December notices and guide pages removed; `EXAM_DATE` provisional (2027-01-30) | Danča passed, Lucka retakes in January and starts from zero; the exact date is not known yet |
| 2026-12-16 | e2e exam date = 30 study days ahead (`e2e/exam-date.ts`) | the suite broke when the real exam date passed (20 failures) |
| 2026-12-17 | Retake on Sat 2027-01-16; written-test points ×3 and the focus criteria (2a–2g, 1f, 1d) ×1.25 in the priority; the test's format (single-answer multiple choice) about twice as often on written-test points; calculations never asked; no emphasis in questions (build check, `src/content/style.ts`) | she failed the written test, which gates the rest; her feedback (one right answer of four, trap wording, nothing highlighted, most questions on physiology/digestion/metabolism) and December data (minerals 48 %, proteins 52 %, multi-select 35 % right; half her time on oral/practical content). Three questions per criterion, two right in each, so no written criterion may stay thin: simulated, focus ×1.5 left the thinnest at ~0.55 predicted recall, ×1.25 at ≥ 0.62 |
| 2026-12-17 | Content review in the admin: Revize (new and changed items as real cards, swipe, one tap) and Připomínky (notes copied for Claude as text); `content_review` table + committed baseline; the greeter hidden | the retake needs a content revision; the owner reviews what it changes the way Lucka will see it, fast, and hands notes over as text Claude can act on; review marks are per version, so a fix comes back on its own |
| 2026-12-18 | Second learner back (Danča, `l2`): her login, settings, progress and admin tab; the comparison line and per-learner notices stay out | she wants to use the app again; the per-learner scoping never left, so only the learner list, her defaults, the tests and the docs return. The teasing comparison line was off in the last week before the first exam, and now one of them has passed: back only if the owner asks |
| 2026-12-18 | Tutor chat ("Zeptat se") on Claude (`claude-opus-5-5`, the owner's personal Console key), behind `TUTOR`; grounded in the checked content, which stays the only course material; open answers are still self-graded | Lucka takes the Výklad to an AI chat when it isn't enough; in the app the chat knows the point, her answer and the course's answers, and tells the course answer from current knowledge. Off by default, admin-only first; limits cap the cost; she knows the owner can read her chats. An AI judge of open answers stays for later, after the chat has proven itself |
| 2026-12-23 | Recall first on single-answer questions that stand without their options; the tutor corrects her answer under it on its own (wrong, guessed, "Nevím", or her own words) and the chat continues from there | Lucka studied with Claude this way while the app was closed (answer from memory, then a correction in her shape); options first turn recall into recognition. Corrections have their own daily limit; a right pick with nothing written costs nothing |
| 2026-12-17 | Safety ×3 → ×1.5 and model case ×2.5 → ×1.5 in the priority | multiplied by the written-test weight they opened her first session with pregnancy, vitamin K, bioimpedance and the cases' BMR chain — none of the first 17 new points from the focus areas; at ×1.5, 15 of the first 25 are; simulated (60 min, weaker learner) the thinnest written criterion went 0.62 → 0.68, every safety point and case still met |
