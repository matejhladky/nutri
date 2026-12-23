# Roadmap & progress log

Exam: **Sat 2026-12-05** (corrected by the user on 2026-11-30, was Fri 2026-12-04; default in `src/lib/exam.ts`, per learner `LEARNER_n_EXAM_DATE`).
Constraint: **local only** until the user approves deployment (Vercel + Neon, private GitHub repo). The user chose to
finish the whole app (M2–M4) before she starts using it.

## M0 — Foundation & pilot slice ✅ (2026-11-22)

Done:
- Repo, Next.js 16 scaffold, `.gitignore` excluding `materials/`, `source/`, env files.
- `pnpm extract` (259 pages; printed page = PDF index), official criteria (`content/criteria.yaml`, 11 competencies / 50 criteria).
- Schema, formulas (course methods), validation, coverage report.
- Engine: evaluate, scheduler, state reducer/replay, planner + simulation script.
- Pilot content: Sacharidy (ch. 2), Metabolismus sacharidů (11.5), Energetická bilance (ch. 15), Nastavení jídelníčku (ch. 17)
  — 64 points / 118 exercises, all 4 types; independent verification pass done, all must/should-fix items applied.

Verified: `pnpm validate` green (content:check, typecheck, lint, 44 unit tests); `pnpm simulate` workload stable.

Findings to carry forward:
- Script contradicts itself across chapters (polysaccharide boundary, "mléčný cukr", glycolysis product, fat targets,
  glycogen amounts). Always grep the whole script.
- 45 min/day ≈ 250 new points in 14 days → keep bank ≈ 250–300 tier A.

## M1 — Usable study loop (local) ✅ (2026-11-22)

Done: login, Dnes, study session (intro + 4 exercise types, feedback, worked solutions, disputed notes, report button),
thin Témata (list, topic page, topic practice) and Pokrok (per competency, weak points), Nastavení (exam date,
daily minutes, logout). Persistence via PGlite/Neon, outbox, session resume.

Verified: `pnpm validate` (45 unit tests) and `pnpm test:e2e` (6 tests, Pixel 7 + desktop): login → study → reload
resumes the same card → events on server; offline answers sync after reconnect; 401 without session. Visual check of
all screens at 390 px and 1280 px.

Not done yet: deployment (needs approval + accounts), content beyond the 4 pilot chapters, client cases.

Original acceptance:
- Dnes screen (days left, today's goal, one *Začít/Pokračovat* button) → session → cards for all 4 types → feedback
  (explanation, source page, disputed note) → suggests stopping at goal, *Pokračovat* continues.
- Persistence: Postgres via Drizzle (PGlite locally, Neon-ready); events idempotent; reload/resume mid-session; retry queue.
- Passphrase auth (signed httpOnly cookie). Exam date + daily minutes settable (minimal).
- "Nahlásit chybu" stores a report and hides the item.
- Playwright smoke: log in → 10 cards → reload → continue → state persisted. Manual check at 390 px and desktop.

## M2 — Syllabus content + planner v2 ✅ (2026-11-22)

Done:
- Exam date fixed to 2026-12-04; the setting was removed (Nastavení shows it read-only).
- **Whole syllabus authored:** 22 topics (ch. 1–24; ch. 9 merged into 8, ch. 23 into 22), 479 points
  (A 285 / B 158 / C 36), 1 080 exercises (choice 663, reveal 207, explain 183, numeric 27).
  Every criterion meets its floor (written ≥ 6 tier A, oral/practical ≥ 4; `reports/coverage.md`).
- Process per batch: author subagent (`docs/content-authoring.md`) → `content:check` → independent verifier subagent
  (`docs/content-verification.md`) on 100 % of new items → the verifier applied its findings → full check.
  Main finding classes: cross-chapter contradictions with conflicting "correct" answers (vegan children, iron in
  pregnancy, alcohol limits, vitamin D for toddlers, waist limits) → one consistent exam guidance in both notes;
  script vs EU law in labelling (allergens, organic, aroma, GMO) → course-disputed; safety gaps in red flags
  (hypoglycaemia when unconscious, chest pain → 155, DM2 meds) → added with notes; duplicates across chapters merged
  or linked; ~300 missing "why" texts added.
- Supplementary (beyond the script, clearly labelled): gut hormones (2c), client types (11b), red flags (3c),
  IBS, coeliac diagnosis, Czech hospital diet numbers (7g), allergen list, E-number ranges, KHS/ČOI split.
- Formulas: WHR, per-kg dose, FFM, % energy from a macronutrient.
- Planner: confusables symmetric + contrast bonus + "Nezaměň s" in feedback; every prerequisite-ready point competes
  for breadth (before, only the first point per topic did → whole criteria unseen); prerequisites inherit the priority
  of what they unlock. `pnpm simulate real 11 45|60` on the real bank.
- `content:check` warns on wrong options without "why", anchors > 12 words, oral/practical tier-A without explain;
  `--only` for parallel authoring. Verbatim scan: no copied run longer than 23 words (tables/lists only).

Verified: `pnpm validate` green (content:check 0 errors, typecheck, lint, 49 unit tests); `pnpm test:e2e` 6/6;
screenshots of Dnes / Nastavení / Témata at 390 px.

**Workload (simulation, 11 study days from 2026-11-22):** 45 min/day → ~208 new points, every criterion ≥ 60 % of its
tier A introduced (written test needs ≥ 50 % correct per criterion); 60 min/day → ~278, every criterion ≥ 75 %,
only 11 tier-A points never seen. Mean predicted recall on exam day 0.93. **Recommend 60 min/day if she can.**

Known limits / open:
- Content is AI-authored and AI-verified only (no human review, by decision); she can report items in-app.
- Image-only content (figures) is covered only where a verifier rendered the page (ch. 9, Obr. 12.7).

## M3 — Model client cases ✅ (2026-11-22)

Done:
- New exercise type `case`: generated client + 2–8 steps (numeric / choice / explain / reveal) with feedback after each
  step; numeric steps chain on earlier steps' correct, displayed results; graded as a whole; new client per repetition.
  Engine (`instantiateCase`, `evaluateCaseStep`), server schema, validation (inputs/placeholders/25 seeds), UI
  (`CaseView.tsx`), formulas `tef`, `tdee-sum`, `energy-goal`, `macro-fat`.
- Topic "Modelové případy" (`25-modelove-pripady.yaml`): 12 tier-A cases — reduction (components), PAL vs components,
  Mifflin vs Katch, Harris vs Mifflin in obesity, muscle gain with macros, diagnostic conclusion (BMI/WHR), one-day
  plan, energy availability/RED-S, senior protein + fluids, red flags (hyperglycaemia → 155), suspected eating disorder,
  difficult clients (supplementary).
- Verified by an independent reviewer (generated 200 seeds per case: fixed-answer choices hold for every client; one
  ambiguous protein step and systematic length cues fixed).

Verified: `pnpm validate` (52 unit tests incl. case chaining/grading/validation), `pnpm test:e2e` 8/8 (new: a case is
worked through and recorded as one answer), screenshots of a case at 390 px.

## M4 — Pre-exam sweep & polish ✅ (2026-11-22)

Done:
- **Sweep:** after the daily goal, "Pokračovat" practises the introduced points with the lowest predicted recall on exam
  morning (tier A first, no repeats within 10 cards). In the final two days it replaces extra new material
  (Dnes: "Pokračovat: procvičit nejslabší místa"). Planner test added.
- **Realistic time:** daily plan counts a client case as ~3 min (not 0.5); simulation uses 3 min per case.
  `simulate real 11 45` → ~207 new, every criterion ≥ ~55 % of tier A introduced; at 60 min → ~272, ≥ 75 % everywhere.
- **"Co trénovat naživo"** (`/priprava`, linked from Témata): what the app can't train — intake role-play, tape/BIA,
  full calculation on paper, one-day menu, difficult-client role-play, referral, recording oral answers, exam logistics
  to confirm with the examining body. Ticks stored per device.
- Polish: case eyebrow shows the case title; Témata tab active on /priprava; web manifest + icons ("Přidat na plochu").
- Deployment prepared, not executed: `docs/deploy.md` (runbook, smoke check, operating reports/content fixes); the app
  refuses to start on Vercel without `DATABASE_URL`.

Verified: `pnpm validate` (53 unit tests), `pnpm test:e2e` 8/8, screenshots of a session, Pokrok and /priprava at 390 px.

## R1 — Reliability ✅ (2026-11-22, after the independent review)

Reproduced and fixed:
- **Duplicate grading on reload** (answer → reload → same card unanswered → 2nd answer; on a new point this moved the
  next review from tomorrow to +5 days). Now the answer is saved in the session with the event; reload shows feedback.
- **Lost case progress on reload** (back to step 1). Finished steps persist; the case resumes at the same step.
- **Premature repeats** (wrong answer → same point 30 s later in daily/topic/continue modes). Now strictly when due;
  natural stopping point with the time of the next step; extra practice separated (see architecture, planner 1 & 8).
- **Stale `point_state` under concurrent writes** (forced interleaving in a test: 1 answer cached instead of 2).
  Version-checked writes with retry; `pnpm db:rebuild`.
- **Queue blocking**: a malformed event failed the whole batch forever, and on the client even prevented the app from
  loading. Per-event validation + client-side guard.

Tests: unit (planner spacing ×4, store race/idempotency/validation ×4 on in-memory PGlite) — 59 total;
browser (Playwright, mobile + desktop): reload after answering, reload mid-case, malformed queued event — 14 total.

Known limits: the Neon path is still unverified until deployment; cross-device: each device keeps its own session.

## R2 — Planner: cover what matters ✅ (2026-11-22)

Done: transparent priority (30 hand-tagged safety points, cases, foundation; `reports/priority.md`); case
prerequisites cut to 1–2; tier C no longer uses the daily new target; minutes-based budget with per-type timing,
expected relearning, 40 % reserved for new material, value-per-minute review selection and visible deferral; max two
failures per point per day; calibration from her observed medians/success rate (server, ≥ 8 samples per type /
≥ 30 reviews); state versioning with lazy rebuild; simulation v2 with matrix. Also fixed two bugs found on the way
(new target growing during the day; first-retrieval wait livelock).

Simulation matrix (11 days; MODEL ESTIMATES — FSRS grading its own predictions; to be checked against her data):

| daily plan | typical learner: minutes/day · tier A · safety · cases | weaker (−20 % accuracy) |
|---|---|---|
| 30 min | 23–45 · 71/297 · 29/30 · 8/12 | 31–50 · 46/297 · 23/30 · 6/12 |
| 45 min | 36–52 (one day 69) · 118/297 · 30/30 · 11/12 | 40–73 · 86/297 · 30/30 · 9/12 |
| 60 min | 44–70 (one day 89) · 164/297 · 30/30 · 12/12 | 49–100 · 124/297 · 30/30 · 11/12 |

Honest compromise: with realistic timing only ~40 % (45 min) to ~55 % (60 min) of tier A can be *introduced* in
11 days; safety points and cases come first, the rest is spread proportionally across criteria. Material she already
knows from the lectures will be cheaper once R3 (ask first) is in — not modelled here. Overruns for a weaker learner
remain until calibration from her real success rate kicks in.

## R3 — Learning flow ✅ (2026-11-23)

Done: ask-first for facts and comparisons (explanation shown after the attempt), explanation-first for concepts,
procedures and cases; production preferred after the first retrieval; honest status definitions (see architecture);
daily counter = answers; hint in a case step counted; stricter partial multi-select; events carry `exerciseType`.
Tests: 69 unit (ask-first, statuses, partial credit, case hint), 14 browser.

Simulation matrix after R2+R3 (11 days, prior knowledge 0.5 — an ASSUMPTION; model estimates):

| daily plan | typical learner: minutes/day · tier A · safety · cases | weaker learner |
|---|---|---|
| 30 min | 18–49 · 65/297 · 28/30 · 8/12 | 21–51 · 46/297 · 23/30 · 6/12 |
| 45 min | 32–58 · 86/297 · 30/30 · 9/12 | 39–70 · 65/297 · 28/30 · 8/12 |
| 60 min | 39–74 · 146/297 · 30/30 · 12/12 | 47–91 · 102/297 · 30/30 · 10/12 |

The honest time model is decisive: realistic per-card times (spoken answers, calculations, cases) mean only about a
third (45 min) to a half (60 min) of tier A can be introduced in 11 days; safety and cases come first. Day-to-day
minutes vary ±30 % around the plan; a weaker learner still overruns until her real success rate calibrates the model.
**Open question for the owner:** with 297 tier-A points far above capacity, should tier A be narrowed in the content
audit (R4) so "tier A" means "realistically coverable core" — or is the priority ordering enough?

## R4 — Content audit ✅ (2026-11-23)

Seven auditor subagents (one per file group, `docs/content-audit.md`) + an independent verifier:
- **Safety & health / legal**: ~230 claims checked against authoritative sources (EFSA, WHO, EU law, SÚKL, SZÚ,
  zákon 110/1997, ADA/ESC/ESPGHAN/NICE/IOC); ~55 corrected — e.g. hypoglycaemia first aid (15–20 g, re-check, nothing
  by mouth if unconscious), warfarin interactions, SGLT2/sulfonylurea caveats, liver/retinol in pregnancy, vitamin D
  supplement limit (SÚKL 2022/2024), forbidden supplement substances (vyhl. 368/2024), caffeine (EFSA 2015), food
  supervision (SZPI/SVS/KHS since 2025; ČOI is not a food supervisor), allergen labelling, organic and GMO rules.
  Logs with source URLs: `docs/audit/G1–G7.md`; verifier (93 confirmed, 2 fixed, 2 softened): `docs/audit/verification.md`.
- **Disputed notes**: ~85 rewritten in the three-part form (script · current evidence/regulation · what is actually
  known about the exam); safety-relevant disputes now test correct practice.
- **Tier A narrowed** 297 → 186 by per-criterion quotas (owner decision); every criterion keeps tier A; all 30 safety
  points and 12 cases are A. Two reconciliation promotions (LDL/HDL roles, breastfeeding).
- **Flags** (`pnpm content:flags`, inspection aids): length cues 97 → 2, recognition-only tier A 38 → 0; remaining
  disputed-MCQ / number flags were inspected and dismissed with reasons in the logs.

Simulation after R4 (11 days, prior 0.5, model estimates): 45 min → ≈ 87/186 tier A introduced (typical learner),
60 min → ≈ 133/186; safety 30/30 and cases 11–12/12 except the 30-min / weaker-learner scenarios.

## R5 — Final fixes & educational audit ✅ (2026-11-23)

- **UI:** a failed report keeps the card (retry, error shown); today's answer count comes from the event log
  (server), not localStorage. Explain self-check: target stated up front ("Zkus zmínit N bodů"), key points judged one
  at a time with later ones hidden, then missed points + model answer + note (grading unchanged). A lucky guess
  ("Tipuji") now shows the Výklad. Dnes checked at 390/820/1440/1920 px: no layout fixes needed.
- **Educational audit** (4 read-only reviewers: ch. 1–9, 10–13, 14–25 + cases, cross-cutting design; reports kept
  outside the repo). No wrong keys found in tier A; main weaknesses were test-wise cues, strawman distractors,
  duplicated scenarios and fixed judgement in cases. 89 exercises changed, 21 added, 13 replaced (removed) by 3 non-overlapping editors, then an independent
  verifier (1 must-fix: PAL labels; 12 should-fix) — all applied. Ids kept; changed meaning → new id or version bump.
- **Flags:** `content:flags` gained `absolute-wrong`, `hedge-key`, `longest-key` for the remaining distractor pass.
- **Not done (owner decision):** tier reallocations, new points/cases (capstone, food diary, 8d, DM2), judgement
  variants of cases, exemplar diagnostic conclusion and one-day menu, splitting multi-fact points.

## R6 — Two learners ✅ (2026-11-24)

A second learner (Danča, a friend of Lucka's) shares the app. Each has her own passphrase (`LEARNER_1/2_PASSPHRASE`), greeting
name and exam date; all personal data is scoped by `learner_id` (events, point state, reports, settings, observed
timing, today's count) and browser storage is per learner. Stale tabs after switching accounts are refused (409) and
reload as the current learner; their queued answers wait for their owner. Existing production data migrates to
learner 1 on first start; learner 2 starts empty. Engine, planner, content and UI unchanged.

Verified: unit tests for token/passphrase handling, per-learner store isolation (same point, reused event id, today's
count, timing, settings, reports, full rebuild) and the migration from the old schema (incl. a dry run on a copy of a
real dev DB); browser tests for separate greeting/date/settings/progress, account switching on one device with a queued
offline answer, and a stale tab of the other learner. Upgrade procedure: `docs/deploy.md`.

## R7 — Study activity ✅ (2026-11-24)

Pokrok opens with the last 14 study days: one sentence for the past 7 days (answers, days with studying, points met for
the first time) and a quiet 14-bar chart (last 7 days darker, today marked, empty days as stubs). Dnes acknowledges
today's answers inside the plan card once she has started, and below it shows the path to the exam (study days so
far sized by answers, today, the days left, the exam) and a map of the syllabus — one square per core point, one bed
per topic, coloured by status, today's new points ringed with a one-off fade-in. Data: answer events per study day from the event log,
scoped to the learner; no new tables. Tests: per-day bucketing (04:00 boundary, 14-day window, intros and re-sends
excluded), date helpers across a month/DST change, the 7-day window for new points, Pokrok/Dnes in the browser,
activity isolation between learners.

## R8 — Admin area ✅ (2026-11-24)

`/admin` behind `ADMIN_PASSPHRASE`: per learner (switch in the header) the path to the exam, scheduled reviews,
activity, statuses, weak points, reports, competencies and topics — the same components and calculations as the app,
read-only on the server. Content explorer: topics → points (Výklad, note, source, criteria, links) → exercises with the
answer key; "Vyzkoušet" opens the real card in a sandbox. Tests: admin/learner tokens not interchangeable, read-only
guard, an overview writes nothing, learners can't open admin, an admin session can't read or write learner APIs,
switching learners shows each one's data, the preview makes no requests and changes no state.

## R9 — Dnes redesign + comparison line ✅ (2026-11-25)

Dnes reworked after two independent design reviews: one dark plan card ("Plán na dnešek", "Ještě …", progress bar in
planned minutes, one caption, button right on desktop), the comparison line with Danča/Lucka right under it (11 states,
emoji, effort only), then on the paper with hairlines: "Do zkoušky zbývá N dní" + a calendar timeline, and the
knowledge map as one 4-row block per topic sorted by status with today's new points dotted. Countdown no longer
duplicated in the sidebar on Dnes. "Upevněno" renamed "Naučeno". Tests: every line state and plural, the server
summary (only aggregates, read-only, per learner), answers over plan, map/timeline markup, browser checks.

## R10 — Calculations without drill ✅ (2026-11-25)

Learner feedback: the formula calculations kept repeating although the formulas need not be known by heart, which was
annoying and slow. Cause: the formula sat behind "Nápověda", using it graded the answer Hard (case step: partial) and
brought the calculation back sooner; cases redid the whole chain every repeat. Now: formulas shown openly with every
calculation (47 of 60; the 13 hints that ARE the tested fact stay as hints); a calculation solved once gives way to the
point's other questions; a solved case repeats only its decisions (calculations shown worked out). Retired "Napiš
rovnici Mifflin-St Jeor"; the Mifflin/Katch explain key points ask for the method, not the constants (v2). Simulation
(9 days, model estimate): calculations 82 → 51 at 45 min/day, 97 → 84 at 60, 91 → 60 at 90; the formula being visible
(fewer failures) is not modelled, so the real effect should be larger. Tests: grading with given steps, solved state
incl. earlier hinted answers, exercise choice, content (every calculation has a formula or a knowledge hint; no
equation asked by heart), browser: formula visible, short case end to end.

## R11 — Plain plan card + "Novinka" notices ✅ (2026-11-26)

Plan card in time and questions only ("Asi 75 minut" / "Ještě asi 67 minut" / "Máš za sebou 24 otázek." / "Pro
dnešek hotovo"; "Kolem 18:30 jich tu ještě pár přibude."); the "se dnes nevejde, přijde zítra" line is gone.
Notices about bigger changes: `src/lib/news.ts` (add an entry to announce one); each learner sees the newest one she
hasn't dismissed, only if she studied before that change; dismissal stored in her settings (`seenNews`, all devices).
First notice: the calculation change (R10).

## R12 — Coverage check, personal notices, admin profile preview ✅ (2026-11-29)

Analysis of both learners after five days (admin screenshots + simulation on the real bank, model estimates): Danča
(~150 answers/day) studied whole topics through Témata — six topics complete incl. supplementary points, fats /
proteins / minerals (written criteria 1b, 1d, 1f) near zero; ~120 of 186 key points. Lucka follows the plan but at
~55 answers/day; ~90 of 186 key points; doing the full plan daily covers all by Wednesday (≈ 145 at her pace).
Planner variants for low volume (criterion floor, larger new share) only moved which criteria end up weak — not done.
Changes: topic practice introduces key points first while any key point is unmet (Danča's route; simulated with her
habits: all key points by Monday); per-learner notices (`learners` in `src/lib/news.ts`, live numbers via
`NewsContext`) linking to her own "Jak na to do pátku" page (`/jak-na-to`, content in `src/lib/guide.ts`: key points
met and where they are missing, why, what to do, the days left, and "pro zajímavost" how the app picks what she
studies), right under Dnes in the menu until the exam (sidebar; bottom bar on phones) so closing the notice loses
nothing; texts use light markup (`src/lib/rich.ts`: app elements such as [[Dnes]] as chips, **bold**, paragraphs); `activity` table + `POST /api/activity`; admin: her live
Dnes in a phone/desktop frame, notice status (seen / link followed / closed), guide page opens, last app open, last
answer, pace, key points per topic, ✓ plan-done days.
One review day before the exam instead of two (`REVIEW_DAYS` 2 → 1, new material until Wednesday for a Friday exam):
simulated over three seeds, the second review day bought ~1 key point of exam-day recall for ~15–25 supplementary
points fewer.

## R13 — "Kočka dne" admin greeter ✅ (2026-11-29)

The admin password is shared with a friend (Mari): the learner overview greets her ("Ahoj Mari"), with a random cat
below the greeting, a different one on every page open (never the same twice in a row). 73 cats from the supplied
bundle (7 attached + 66 fetched by its downloader), resized to WebP (2.6 MB in all) in `public/admin/cats`, which
only an admin session can load; titles from the bundle are the alt texts.

## R14 — Cases without calculations, each calculation type only once ✅ (2026-11-30)

Learner feedback (Lucka): the formulas still looked "the same as before". Cause: R10 retired standalone calculations,
but a case went short only with every calculation right in one attempt and no hint — 2–6 calculations per case, so a
38–72 % chance per attempt at 85 % per step, 0 % for the four cases whose table sits behind Nápověda; she met 11 of 12
cases in the days right after R10. Owner: they don't need the calculations and they slow them down. Now client cases
never ask a calculation — the numbers come worked out and only the decisions are asked (a case is ~1–4 decisions
instead of up to 7 steps). Standalone calculations: a calculation type (formula + unit; 21 in the bank) right once
anywhere, hint or not, retires its standalone questions; a calculation-only point (Harris-Benedict) is no longer
scheduled. Answers saved earlier (case steps included) are re-checked from their stored responses when states are
rebuilt (STATE_VERSION 5), so past work counts; the rebuild after deploy runs per learner in 3 queries instead of ~3
per point (local copy, 230 points: 61 ms). No schema change. The "Vysvětli, jak spočítáš…" questions stay (oral exam:
the method in words). Tests: per-type recording (hint, slip, given), state, cases with every calculation given,
retirement, planner skipping a calculation-only point, server re-check + batch rebuild, browser: a case with only its
decisions asked, reload mid-case with worked-out steps.
Standalone calculations can be skipped without penalty: "Ukaž výpočet" (instead of "Nevím, ukaž postup") shows the
worked solution and counts the calculation and its type as done — not an answer, the point's memory is untouched.
Recorded as an intro event marked `shownWorked`, which the previous reducer reads harmlessly (a new event kind would
make it fail on replay after a rollback).
Comparison line with the other learner removed from Dnes for the last week before the exam (owner: not good for
the final days). `buddyLine` stays in `src/lib/buddy.ts`; the other learner's aggregate numbers still reach the
client for Lucka's tempo notice.
Closing two notices in quick succession (Lucka has the tempo notice open, the formula notice may follow) could lose a
close (each save sent the whole list as last known) — saves now carry every close of the session and go one after another.

## R15 — Multiple-choice questions less guessable, batch 1 ✅ (2026-11-30)

Owner: many questions give the answer away by tone. Five independent reviewers went through all 697 choice questions
(671 + 26 choice steps in cases); a separate verifier checked every proposal against the script. 211 proposals,
decided by the owner in batches on a local review page (`review/`, gitignored, never deployed). Batch 1: 26 decided,
22 accepted and applied (3 with the owner's wording), 4 refused (left as they were; a reworked red-flag question goes
to the next batch). Includes 3 content fixes: makro/mikro threshold explanation (calcium need is ~1 g, p. 56/218),
a defensible BPA lure in sterilised cans, and a "forbidden by law" lure for blends without doses (EU law does require
per-ingredient amounts). A second verifier pass over the applied diff led to 5 more wording fixes (e.g. energy drinks
are "méně vhodné", not a side drink; singular/plural cue in the intermittent-fasting question). Versions bumped where
the question changed.

## R16 — Questions batch 2; daily goal at the planned time; extra points by thinnest criterion ✅ (2026-12-01)

Questions: batch 2 of the review — 17 decided, 16 accepted and applied (one with the owner's wording, incl. the reworked
red-flag question and one model-case step), 1 refused. A verifier pass over the applied diff found nothing wrong and
led to 8 wording fixes (e.g. MKN-10 vs MKN-11 in the anorexia BMI explanation, "Zkušenější výživové poradkyni" in the
eating-disorder case). The review page now sorts the remaining 169 into crucial (35) / worth it (64) / optional (70).

Planner: (1) the daily goal never registered while reviews were due — after the review budget was spent, one more
review was selected after every answer — so Dnes said "hotovo" only when nothing at all was due and the admin missed
the ✓ on her biggest days; now the goal ends at the planned minutes and the rest waits under "Pokračovat dál".
(2) Extra (B) points are chosen by the coverage of all key + extra points of their criterion instead of chapter order
(see `docs/architecture.md`, planner step 3; simulated before implementing).

## R17 — Learner analysis from a production backup; Thursday tips ✅ (2026-12-03)

`pnpm analyze backups/nutri-….json [--sim]` replays the production event log with the app's engine (it matched the
cached states exactly) and reports per learner: answers per study day, FSRS-predicted vs. actual recall per exercise
type, key/extra points met, coverage and predicted recall per written-exam criterion, struggling points, accuracy per
topic; `--sim` compares study options for the days left. Findings on 2026-12-03: on multiple choice (the written-exam
format) the predictions hold (Lucka 70 % right vs. 79 % predicted, Danča 78 % vs. 82 %); the self-graded recall and
explanation cards are where answers fail (Danča: "Nevím" on ~20 % of them and on 24 of 26 calculations), which
inflates her review backlog. Simulated: topic practice in the thinnest written-exam topics on the last day with new
material lifts those criteria by 10–25 points; multiple-choice-only reviews in the last days would add only 1–2 (not
done). Personal "Tip na čtvrtek" notices with two answers ("Rozkaz!" / "Starej se o sebe"), both closing it.

Fix: closed notices accumulate on the server — a tab loaded before a close elsewhere sent its own, older list and could
reopen it. Found while checking why Lucka's close of 30 Nov (logged as activity) was not in her settings; the data don't
show which way it was lost (a failed save, swallowed by the client, is the other candidate).

## R18 — Maintenance mode ✅ (2026-12-16, after the exam)

The exam is over (Danča passed; Lucka retakes it in January). Before the cleanup for one learner and the data reset,
production goes into maintenance: `MAINTENANCE=1` makes the proxy show a sign in place of every page ("Nutri se teď
dusí pod pokličkou", with the app's nutrition declaration), closes both logins, the admin area and the API (401, so an
open tab goes to /login and so to the sign; nothing is written), clears both session cookies, and the sign forgets the
app's browser data so queued answers from before the reset are never sent after it. A tab she returns to now goes to
/login when its "opened the app" call finds no session (before, that error was ignored). Runbook: `docs/deploy.md`.
Checked on a production build: a navigating tab and a tab returned to after 30+ minutes both land on the sign.
Known: 20 e2e tests fail since the exam date passed (same failures without this change) — fixed with the new date.

## R19 — One learner, fresh start ✅ (code 2026-12-16)

Back to one learner (Lucka) for the January retake: `LEARNER_IDS = ["l1"]`; the second learner's settings, the
comparison line (`buddy`), the admin switcher and the per-learner notice targeting are gone. The per-learner scoping
stays (Danča's reports remain in the database, and tests now check they never reach Lucka). The December notices and
both "Jak na to do soboty" pages are removed; the mechanisms stay (empty), with the general explainer kept for reuse.
`EXAM_DATE` is provisional (Sat 2027-01-30) until the date is known. `pnpm db:reset`: backup, then delete events,
point states, settings and activity in one transaction (reports and schema stay). `pnpm analyze` reads old backups
(every learner in them; `EXAM_DATE=` for an older run). e2e runs with an exam 30 study days ahead, so it no longer breaks
when the real date passes.

## R20 — Retake version, step 1: the written test first ✅ (2026-12-17)

Her feedback after 5 Dec: she failed the written test, and that ends the exam there; the oral part felt fine. The test:
one question, four options, one right; tricky wording — negatives, "nejvíce / především", what is formed, stored,
acting or absorbed where, absolutes, the same fact asked both ways — "more comprehension than knowledge"; most
questions on physiology, the digestive tract and metabolism; she asks for no highlighting in questions. Her December
data (backup of 2026-12-16): multiple choice 69 % right (multi-select 35 %), weakest minerals (1f, 48 %) and proteins
(1d, 52 %), then 2a–2d 62–65 %; her mistakes on "where" questions swap related things (leptin/ghrelin, α/β cells,
intrinsic factor/chymosin, portal vein/lymph); her fastest answers were her best (80 % under 10 s), so not rushing;
half her answer-minutes went to oral/practical content. The official standard (checked 2026-12-17): three questions
per criterion, ≥ 50 % in each — two of three.

- Exam date Sat 2027-01-16 (`EXAM_DATE`): new material until Thu 14 Jan, Friday for review.
- Priority: written-test points ×3 (`written`, set by the build: any criterion with method P), focus criteria
  (2a–2g, 1f, 1d) ×1.25 on top; safety and model cases ×1.5 (were ×3 / ×2.5: with the written weight they opened her
  first session with pregnancy, vitamin K, bioimpedance and the cases' BMR chain, none of the first 17 new points from
  the focus areas; now 15 of the first 25 are). It orders new points and weighs reviews on a short day; the pre-exam
  sweep prefers written-test points. Oral key points still come in among the written extra points.
- Rotation: on written-test points a single-answer multiple choice counts as used half as much as other forms — about
  twice as often, recall and explanation in between (multi-select counts as another form).
- Calculations are never asked; en.bmr-harris (a calculation only) is no longer studied or counted.
- Questions are plain sentences: 19 capitalised words lowercased (NENÍ, NEtvoří, HORNÍ…); the build rejects capitals
  and markup in prompts, options and hints (abbreviations listed in `src/content/style.ts`).
- `pnpm simulate` runs from 2026-12-19 to the exam and reports the written test: time share, share of questions in
  the test's format, and per written criterion the share of points met and predicted recall.

Simulated (28 days from 19 Dec, model estimates; her real accuracy in December was lower than predicted): at
60 min/day 70 % of the time on the written test, two thirds of its questions in the test's format, every written
criterion 88–100 % met (predicted recall 0.83–0.96), 184/186 key points, every safety point and case; a weaker learner
(accuracy ×0.8) 82–100 % met (recall 0.68–0.90), 179/186; at 90 min/day the weaker learner meets everything (recall
0.79–0.94, 77 % of the time on the written test). At 45 min/day the bank doesn't fit (fats, vitamins, food technology,
additives ~60–70 % met, 26 key points missed) — she should study 60–90 min. Compared: written ×2/×3/×4 at 45/60/90
min, focus ×1/×1.25/×1.5, safety/case ×3/×2.5 vs ×1.5 (`src/engine/priority.ts` keeps the reasoning).

Next (step 2): content batches in her focus order — digestion and absorption, hormones and glands, minerals,
metabolism, then the rest — each revising the existing points (script check, test-like wording, multi-select and
three-option questions rewritten as one right answer of four) and adding the trap questions she described. Then a
practice test (75 questions, 75 minutes, scored by the real rules).

## R21 — Content review in the admin ✅ (2026-12-17)

Before the content revision, so the owner sees each new or changed question the way Lucka will see it and can hand
notes over quickly.

- **Revize** (`/admin/revize`): the queue of new and changed items — each point's Výklad and each question as the
  real card, laid out and working as in the app, with the controls below it: ‹ Připomínka · V pořádku › (also ← → and
  a swipe). A note: tags (Špatná odpověď, Víc správných, Nejasné zadání, Moc snadné, Mimo skripta, Čeština) and text.
  Labels Nové, Upraveno, Upraveno po připomínce. Any topic can be browsed whole. Nothing else on the page — no usage
  hints or extra labels (the owner's rule for the UI).
- **Připomínky** (`/admin/pripominky`): notes new / handed over / resolved; "Zkopírovat pro Clauda" copies the new ones
  as plain text (ids, topic › point, the question with ✓/✗ options, the note) and marks them handed over. A fixed
  item comes back to Revize; marking it fine resolves its notes.
- Stored in `content_review` (the admin's own table; no learner data); baseline `content/review-baseline.json`
  (1588 items: 490 explanations, 1098 questions) written by `pnpm content:baseline`.
- The "Ahoj Mari" greeter is hidden (`SHOW_GREETER` in `src/lib/cats.ts`).

The loop from step 2 on: batch → `content:check` → verifier → commit → the owner reviews it in Revize → notes pasted
from Připomínky → fix, check, commit → the fixed items come back as "Upraveno po připomínce". Since 2026-12-21 the admin
stays open in maintenance mode, so the review goes on while she waits for the finished version.

## R22 — A narwhal on Dnes ✅ (2026-12-18)

A narwhal lives in the plan card (`src/components/today/Narwhal.tsx`, SVG + CSS, `narwhal-*` in globals.css): it
swims from side to side, stops at each end to blow bubbles, turns and swims back; it bobs, flicks its tail and blinks.
Phone: a strip at the top of the card; wide screen: the space above the button. Still with reduced motion.

## R23 — Danča back ✅ (2026-12-18)

The second learner returns (`LEARNER_IDS` = l1, l2): her own passphrase (`LEARNER_2_PASSPHRASE`), greeting, exam date
(default the same as Lucka's), settings and progress, and her tab in the admin. The two-learner tests are back (unit:
sessions, migration, store; e2e: separate greetings, dates, settings and progress, switching learners on one device,
a stale tab, admin access and overview; the e2e server runs her exam five days after Lucka's). Not back: the comparison
line on Dnes and per-learner notices (none are planned). Steps in Vercel: `docs/deploy.md` "Danča back".

## R24 — Tutor chat ("Zeptat se") ✅ (code 2026-12-18; off until the owner switches it on)

A chat about the point on screen, on Claude (`claude-opus-5-5`, effort low, streamed, refusal fallback on): on the
Výklad, on a point in Témata, and on a card once she has answered (never before). It gets the point's topic, its
questions with the course answers, related points and what she just did; for the exam the course answer counts,
disputed points keep their three parts, numbers only from the material, safety first in counselling. One suggested
question in an empty chat; a failed reply can be asked again; she can flag a reply; the conversation stays while the
card does. Admin: her conversations under her overview (flagged ones marked); a try-out in the preview. Stored in
`tutor_conversations` / `tutor_messages` (`db:reset` deletes them, `db:backup` keeps them). Behind `TUTOR` (off |
admin | on) and `ANTHROPIC_API_KEY`; limits 1000 characters, 20 messages a conversation, 40 a learner a day.
Tests: unit (prompt, scoping, history, limits, the API on the scripted model), e2e on the scripted model (the chat,
retry, Výklad and Témata, learner isolation, admin try-out). `pnpm tutor:eval` (~40 questions, ≈ $2) is ready; it
runs once the key is in `.env.local`. Steps: `docs/deploy.md` "Tutor chat".

## R25 — Retake version, step 2: the content in the test's format ✅ (2026-12-21)

Every topic with written-test points, in four batches: minerals, the body, metabolism; carbohydrates, fats, proteins,
vitamins; nutrient groups, alcohol, phytochemicals and recommendations, body measurement (and the last two off-format
questions in diseases); food technology, additives, labelling. Each file by an author (the whole script grepped for
contradictions), then an independent verifier (`docs/content-verification.md`); findings applied, validated and
committed per batch.

- Every choice question on a written-test point is one question, four options, one right: 76 multi-select and
  three-option questions converted (version bumped). Side points (tier B/C) with a single reveal or explain question
  and the model cases stay as they are.
- 125 new questions in the test's style: which statement doesn't hold, the same fact asked both ways, where something
  is formed, stored, acting or absorbed, "nejvíce / především". One duplicate removed; exercises 1125 → 1249.
- Rules the reviews settled, now in every brief: the false statement of a "neplatí" question is not the only absolute
  (jen, vždy, musí…) and none of its options is negated; the key is not the option sharing a part with all the others,
  nor the longest or the only hedged one; a statement false only per the script says "podle skript"; rank words
  ("hlavně") are in the Výklad too; the script's own terms (minerální látky, not minerály).
- Corrections: chymosin in children's stomachs (course-disputed: humans have only a non-functional gene, p. 74);
  EPA/DHA called essential (course-disputed, p. 130 vs pp. 24, 26); fibre is "not the main source of energy"
  (8 kJ/g); the vitamin C stone risk is in the script after all (p. 239, audit corrected); organic food may contain
  only additives from the EU's closed list; allergens and additives from spice mixes under 2 % are always listed; the
  NOVA and vitamin K notes.

Simulated (25 days from 22 Dec, final content, model estimates): at 90 min/day every key point, safety point and case,
every written criterion met — predicted recall 0.92–0.98, for a weaker learner (accuracy ×0.8) 0.80–0.88 at about
100 real minutes a day; at 60 min/day 178/186 key points (weaker 165, recall 0.54–0.92, additives and food technology
weakest); at 45 min/day 154/186. For her: 90 minutes a day (60 at the least), every day.

## R26 — The narwhal follows her day ✅ (2026-12-22)

The narwhal on Dnes (R22) gets a spiky tusk and a mood from her own data (`src/lib/narwhal.ts`, unit-tested): before
she starts it waits and now and then nods towards the button; in the middle of the plan it works along in reading
glasses, swimming faster; with the plan done it rejoices (hearts among its bubbles, tricks of its own); at night
(22:00–06:00) it sleeps, unless she is mid-plan. Arriving at Dnes it celebrates the finished plan, greets her the first
time and after two days without studying, and cheers on exam day; 3 and 7 days in a row put hearts among its bubbles.
It never sulks over a missed day. Now and then (1 in 20) when she opens the app — or comes back to it after 10 minutes
away — it lies on its back playing dead, a cross for an eye and the tongue out; twice it opens the eye a little to see
whether she is watching, then it jumps back up and swims on laughing; tapped, it gets up at once. Not while it sleeps,
nor instead of celebrating the finished plan or cheering on exam day. Tapped, it does a trick (hop, barrel roll,
somersault, wiggle, pirouette); five quick taps make it dizzy; asleep, it wakes up for a few seconds. No text, no hints.
Reduced motion: still, no tricks. e2e: after she has answered today it no longer waits; five taps make it dizzy; found
playing dead, a tap gets it up.

## R27 — The countdown as a week calendar ✅ (2026-12-22)

The line of one dot per day under "Do zkoušky zbývá N dní" stretched across the whole width on a wide screen and was
squeezed on a phone (weekday labels hidden). Now a small calendar, a week a row (po–ne, today's weekday in the header
marked): from her first study day of the last 14 to the exam — study days as dots sized by answers, days without study
as specks, today ringed, the days left as small rings, the exam as a diamond with "zkouška" under it. On a phone the
seven columns spread across the width (Monday's at the text edge, Sunday's at the right edge); on a wide screen the
calendar is compact (about 190 px) and sits beside the knowledge map under one hairline, so neither floats in empty
space. A distant exam's week follows the next five weeks after "⋮". Same calendar on the admin
overview; the screen-reader sentence is unchanged. Unit tests: days drawn, start, gap, label.

## R28 — Lucka's song, and the narwhal dances to it ✅ (2026-12-22)

The owner's surprise: a song for Lucka ("Cesta ti nikdo nezkrátí", 4:42) on her Dnes. A round button beside "Začít"
in the plan card: a note in a thin ring, which hums once a while after Dnes opens, until her first play; while it
plays, three bars dance and the ring fills with the song; a tap pauses. One player per app load
(`src/client/song-player.ts`), so the song goes on while she studies; the phone's media controls show its title. Per
learner (`src/lib/song.ts`; Danča has none). The mp3 (`public/audio/`, tags and cover art stripped, loaded only on
play) sits behind the learner gate: only a signed-in learner gets it (the admin's profile preview stays inert). Each
play from the start is recorded (`song-played`); the admin overview shows "Písnička: pustila N×".

While it plays the narwhal dances, all over the card, to the beat and to the words. The pose is a pure function of the
song's time (`src/lib/dance.ts`), so pausing, seeking or coming back to Dnes mid-song keeps it in step. A choreography
(`src/lib/dance-cesta.ts`) has three tracks in beats: parts (each section danced in a style: drifting with eyes closed
to the intro's strings, nods for the verses, a four-bar round of hops, nods, a spin and a shimmy for the choruses,
rapid nods for the triplets, hard ones for the double time, a woozy wobble, question-and-answer tilts and hops), cues
(moves on the words: a hop and a heart for "Ahoj, Lucko", a tilt for a question, curled up under the blanket, a bubble
and a spin for "bublinka, otočka", asleep on "nechá spát", dizzy on "Babylon", flat on its back for the sigh, a sly
look for "komplexní sacharidy", sparkles for "svítí ve tmě", puffed up for "na jeden nádech", hearts at the end) and a
path (where it swims: across and back on "tam a zpátky", reading along a line and back to its start on "Znova. Hezky
zleva.", stop by stop on the tram, back to the edge on "od nuly", turning to ask and to answer). The beat (77.8 BPM,
first bar at 0.116 s) was measured from the recording, the words timed by a local speech-recognition pass
(faster-whisper) aligned to the lyrics. Notes, hearts, sparkles, bubbles and z's rise from where the blowhole was.
Stopped, it settles and swims on from where it is; at the song's end it bows and a heart rises. No dance with reduced
motion. Tests: dance (the layout, no jump between frames across the whole song, styles, the flop, turns, notes), proxy
(the file isn't public), e2e (plays, dances, pauses; none for Danča).

## R29 — Recall first, and the tutor corrects her answer 🚧 (code 2026-12-23; behind `TUTOR`)

From how Lucka studied with Claude while the app was closed (a short card, answer from memory, correction, teach it
back). **Recall first** (no AI): a single-answer question whose wording stands without its options (`src/lib/recall.ts`:
not "který výrok", not a negative, not "z uvedených"; about 4 in 5) shows the question alone. She answers from memory,
typing a few words if she likes, then "Ukázat možnosti"; her words stay above the options. A recall card ("Ukázat
odpověď") takes her words too. Her words are recorded with the answer (`recall`, `text`). The admin's Revize shows the
options at once. **The correction** (AI): after a wrong answer, a guess, "Nevím" or anything she wrote, the tutor's
reply appears under the answer on its own: what's right first, at most three fixes each with a memory aid, the words
she might confuse; after "Nevím", step by step. On a recall card it comes before she rates herself. It is the start of
the card's conversation ("Zeptat se" goes on from it; the request the app sent is stored as `auto` and not shown). Not
for a right pick with nothing written, a card restored after a reload, or Revize. Its own limit: 60 a learner a day,
apart from her 40 messages. Scheduling is unchanged. Claude's mark (Simple Icons, in Claude's colour) is on every
"Zeptat se", the correction and the chat; with a correction, "Zeptat se" sits in its box. The yellow notes ("Skripta se
tu liší", "Nad rámec skript") start closed, below "Zeptat se" (open in Revize and Obsah, where they are reviewed). Tests: unit (which questions go blind, when a correction comes,
the prompt, the API and its limits), e2e (recall first, the correction on a choice and on a recall card, none for a
right pick, the admin try-out). Before Lucka gets it: the owner tries it in the preview (`TUTOR=admin`), then
`pnpm tutor:eval --yes` on the real model. Later, maybe: teach-back after a few new topics.

## Status

The December run (M0–M4, R1–R17) is over: Danča passed, Lucka retakes the exam on Sat 16 Jan 2027; Danča uses the
app again (R23). Production (Vercel + Neon) is in maintenance mode (R18) with the data reset (R19). The retake version
is ready: step 1 (R20), the content review in the admin (R21) and step 2, the content in the test's format (R25); the
tutor (R24) is in the code, off until `TUTOR` is set. Next: push and reopen (`docs/deploy.md` step 5) with her daily
time at 90 minutes; the owner reviews the step 2 batches in Revize (fixed items come back there on their own).
Possible later: a practice test (75 questions, 75 minutes, scored by the real rules). Known limits: content is
AI-authored and AI-verified (the owner's review is under way in Revize); the time model is an estimate until
calibrated by her own answers; Czech supplement and food law changed in 2024–2025 and may change again.
