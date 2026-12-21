# Nutri

Study companion for two learners. Lucka (`l1`) prepares for her retake of the Czech exam *Výživový poradce* (NSK 69-042-N)
on **Sat 16 Jan 2027** (first attempt 5 Dec 2026: she failed the written test, which gates the oral and practical parts).
Danča (`l2`) passed in December and uses the app too (her login was off from 2026-12-16 to 2026-12-18).
Production is in **maintenance mode** (`MAINTENANCE=1`) until the version for the retake is ready.
Vision: `docs/vision.md` · Architecture & decisions: `docs/architecture.md` · Roadmap & progress log: `docs/roadmap.md` ·
Deployment runbook: `docs/deploy.md`.

@AGENTS.md

## Commands

- `pnpm extract` — PDF → `source/pages/NNN.txt` (+ outline). Needed for anchor checks and authoring.
- `pnpm content:build` — validate content, write `src/generated/content.json` + `reports/coverage.md`
- `pnpm content:check` — build + verify every anchor phrase exists on its cited page
  (`--only a.yaml,b.yaml`: check just those files against committed content, write nothing)
- `pnpm validate` — content:check, typecheck, lint, unit tests. **Run before every commit.**
- `pnpm simulate [points] [days] [minutes]` — planner workload simulation
- `pnpm dev` — local app (needs `.env.local` with `LEARNER_1_PASSPHRASE`, `SESSION_SECRET`; see `.env.example`;
  without `DATABASE_URL` data lives in embedded PGlite `.pglite/`)
- `pnpm test:e2e` — Playwright smoke tests; builds and serves on :3100 with an isolated `.pglite-e2e/` DB
- `pnpm db:rebuild` — rebuild the cached `point_state` from the event log (DATABASE_URL or local PGlite)
- `pnpm db:backup` — export all tables to `backups/*.json` (gitignored) without touching the schema
- `pnpm db:reset [--yes]` — backup, then delete all study data (events, states, settings, activity, tutor chats;
  reports stay)
- `pnpm content:flags` — quality flags for inspection (`reports/flags.md`); `pnpm simulate matrix` — planner scenarios
- `pnpm content:baseline` — record the current content as what the admin's Revize compares against (only to start the
  review afresh; marks are kept per version, so changed items come back anyway)
- `pnpm tutor:eval` — the tutor on ~40 test questions → `reports/tutor-eval.md`. Without flags it only estimates the cost;
  `--fake` runs the scripted model (free); `--yes` runs the real model (≈ $2 of the owner's money: ask first)

## Hard constraints

- **Never commit** `materials/` (copyrighted PDF), `source/` (verbatim extraction), `.env*`, or secrets. Repo stays private.
- Learner data is **always scoped by `learner_id`** (server queries, browser storage keys, API learner header).
- Content is **paraphrased**; anchor phrases ≤ 12 words. No long verbatim passages anywhere in the repo.
- Learner-facing text is **Czech**, informal "ty", feminine forms where addressing her ("Věděla jsem").
- UI stays **minimal** (learner and admin): no usage instructions or hints, no informative labels or annotations the
  task doesn't need. Show content the way the app shows it.
- Do not deploy, push, or create external services without the user's explicit approval. Build locally.
- `ANTHROPIC_API_KEY` (the tutor; the owner's personal Console account) lives only in `.env.local` and Vercel: never
  export it in a shell, print it or commit it. Tests and local work use the scripted model (`TUTOR_FAKE=1`). The tutor
  always calls api.anthropic.com: this shell's `ANTHROPIC_BASE_URL` / `ANTHROPIC_CUSTOM_HEADERS` are Claude Code's.
- Content is "code": YAML in `content/` is the source of truth; never generate content at runtime. The one exception is
  the tutor chat ("Zeptat se"): it explains around the checked content at runtime and never becomes course material.

## Content rules (see `docs/content-authoring.md`, `docs/content-verification.md`)

- Teach what the **script** says. Where the script contradicts itself or mainstream science, keep the course answer,
  set `status: course-disputed` and explain in `note`. Additions beyond the script → `status: supplementary`.
- Before finalising a point, grep the WHOLE script (`source/pages`) for the key term — contradictions are usually in another chapter.
- First criterion in `criteria` is the primary one (planner uses it for breadth).
- Questions are plain sentences: no word in capitals for emphasis, no markup (the build rejects them; abbreviations are
  listed in `src/content/style.ts`). The written test's format: one question, four options, exactly one right.
  Calculations are no longer asked (since 2026-12-17) — don't author new `numeric` exercises.
- Tier A = realistically coverable core (≈ 185 points; per-criterion quotas in `docs/content-audit.md` §3); B = useful,
  still reachable; C = not scheduled in daily flow. `safety: true` (hand-tagged) and model cases always stay A.
- Disputed notes use the three-part form (Skripta · Současné poznatky / předpisy · Ke zkoušce) and never claim to know
  the examiner's answer; in counselling/safety contexts correctness wins (see `docs/content-audit.md`).
- Every batch: author → `pnpm content:check` → independent verifier subagent with `docs/content-verification.md` → fix → commit.
  The owner then reviews it in the admin (Revize) and pastes notes from Připomínky; each names `point › exercise`.
  Treat them like verifier findings (check the script, fix, bump `version` if the meaning changes, check, commit);
  the fixed items come back to Revize on their own.
- Stable ids. Changing an exercise's meaning → bump its `version`. Never reuse an id for a different meaning.

## Code map

- `src/content/` — schema (zod), formulas (course calculation methods, seeded params), validation
- `src/server/tutor/` — tutor chat: `prompt` (pure, from the content), `provider` (the only Anthropic SDK user; scripted
  model with `TUTOR_FAKE=1`), `store`, `handler` (both API routes), `mode` (`TUTOR` = off | admin | on)
- `src/server/` — DB adapter, event store, auth · `src/client/` — store (optimistic state), outbox, session
- `src/components/study/` — study screen & cards · `src/app/(app)/` — pages · `src/app/api/` — route handlers
- `src/engine/` — pure, shared client/server: `evaluate` (answer → grade), `scheduler` (ts-fsrs wrapper),
  `state` (event-log reducer), `planner` (what next), `time` (study-day boundaries, Europe/Prague 04:00)
- Engine code must stay pure and deterministic (no Date.now() inside; pass `now`).
