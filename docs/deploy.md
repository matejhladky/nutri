# Deployment runbook

In production since November 2026. Since 2026-12-16 in maintenance mode, for the January retake (see below).

Target: private GitHub repo → Vercel (Hobby) → Neon Postgres (free, via the Vercel Marketplace). One learner, with
her own passphrase. Nothing here costs money on the free tiers; check the current tier limits before creating anything.

## Before the first deploy

1. **Repo hygiene** (already enforced by `.gitignore`): `materials/` (course PDF), `source/` (extracted text), `.env*`,
   `.pglite*/` must never be committed. Check: `git ls-files | grep -E "materials|source/|\.env|pglite"` → empty.
2. **Private GitHub repo:** `gh repo create nutri --private --source . --push` (the repo must stay private: it contains
   paraphrased course content).
3. **Vercel project:** import the repo. Framework Next.js, defaults are fine: `pnpm build` runs `content:build`
   (needs only `content/`, not the PDF) then `next build`. Node 24, pnpm 11 via `packageManager`.
4. **Neon:** Vercel → Storage → add Neon (Marketplace) and connect it to the project; it sets `DATABASE_URL`.
   Tables are created automatically on first request (`src/server/db.ts`).
5. **Environment variables** (Production):
   - `LEARNER_1_PASSPHRASE` (Lucka), `LEARNER_2_PASSPHRASE` (Danča) — easy to type on a phone but unguessable (e.g.
     4 random words), all different. Send each privately to its learner only; an unset passphrase turns that login
     off. Optional: `LEARNER_n_NAME` (greeting, vocative; defaults "Lucko", "Dančo") and `LEARNER_n_EXAM_DATE`
     (YYYY-MM-DD, default `EXAM_DATE` in `src/lib/exam.ts`).
   - `ADMIN_PASSPHRASE` — opens `/admin` (read-only overview of each learner's data, content review, content explorer
     with a sandboxed preview). Different from both learner passphrases; leave unset to turn the admin area off.
     Optional `LEARNER_n_LABEL` = the name shown there (nominative; defaults "Lucka", "Danča").
   - `SESSION_SECRET` — `openssl rand -base64 32`.
   - `DATABASE_URL` — set by the Neon integration. Without it the app refuses to start on Vercel (no silent local DB).
   - Optional, the tutor chat: `ANTHROPIC_API_KEY` and `TUTOR` (off | admin | on) — see "Tutor chat" below.
6. Deploy.

## Smoke check after deploying (5 min)

- Open the URL on a phone → login with the passphrase → Dnes shows days left and today's plan.
- Answer ~5 cards, reload mid-card → the same card comes back.
- Open the app on a second device (or private window) → same progress after login.
- `curl -i https://<url>/api/state` without cookie → `401`.
- Témata → "Modelové případy" → work one case to the end.
- On her phone: browser menu → "Přidat na plochu" so it opens like an app.

## Operating it

- **Content fixes:** edit `content/topics/*.yaml` → `pnpm validate` → commit → push → Vercel redeploys. Her progress is
  kept (it is stored per point; exercise edits never lose it; bump an exercise `version` if its meaning changes).
- **Reports ("Nahlásit chybu"):** Neon SQL editor: `SELECT * FROM reports WHERE NOT resolved ORDER BY created_at;`
  (`learner_id` says who: `l1` Lucka, `l2` Danča) — fix the item, deploy, then `UPDATE reports SET resolved = true WHERE id = …;` (the item
  reappears for that learner; a report only ever hides the item for the learner who sent it).
- **Backup / inspection:** Neon keeps point-in-time history (and a branch is an instant copy);
  `DATABASE_URL='…' pnpm db:backup` exports every table to `backups/` locally. The `events` table is the source of
  truth and `point_state` can be rebuilt from it.
  `pnpm analyze backups/nutri-….json [--sim]` turns such a backup into a per-learner report (read-only).
- **Rotate access:** change a `LEARNER_n_PASSPHRASE` (that learner's new logins) and `SESSION_SECRET` (logs out every
  device), redeploy. Removing a passphrase also ends that learner's existing sessions.
- **Fresh start** (`pnpm db:reset`): backs up every table, then deletes all study data — events, point states, settings,
  activity, tutor chats — in one transaction; reports, the content review and the schema stay. Without `--yes` it only backs up and shows the counts.
  Only while maintenance mode is on (no open tab may write during or after it).

## Maintenance mode (`MAINTENANCE=1`)

Every learner page shows the maintenance sign (`src/app/udrzba`, "Nutri se teď dusí pod pokličkou"); the learner
login is gone, every learner API call answers 401 (an open tab then goes to /login and so to the sign) and writes
nothing, the learner session cookie is cleared, and the sign forgets the app's browser data (`nutri.*`: queued answers,
open session, ticks) — so nothing from before a data reset comes back later. The admin area stays open to the admin
(since 2026-12-21), so the content review goes on while the learners wait; it writes only its own table
(`content_review`). Locally: `MAINTENANCE=1 pnpm dev`.

1. Vercel → Settings → Environment Variables (Production): add `MAINTENANCE=1`; replace `SESSION_SECRET`
   (`openssl rand -base64 32`; logs out devices that never open the sign during maintenance); new passphrases as
   needed. Env changes apply only to a new deployment: push, or Deployments → Redeploy.
2. Check: the URL shows the sign (also `/login`); `/admin` asks for the admin passphrase;
   `curl -i https://<url>/api/state` → `401`.
3. While it is on, nothing touches the learners' data (only the admin's review marks are written): back up, reset or
   migrate safely.
4. Off: delete `MAINTENANCE` (with the new passphrases in place), redeploy.

## Fresh start for the January retake (2026-12-16)

After the first exam (5 Dec 2026) the app goes back to one learner (Lucka) and starts from zero; the second learner's
code is gone (her rows stay in backups and in `reports`).

1. Maintenance on (section above), with new `SESSION_SECRET` and passphrases; delete `LEARNER_2_*`.
2. **Back up:** Neon console → Branches → create a branch from `main` (e.g. "before-reset-2026-12-16").
3. `DATABASE_URL='…' pnpm db:reset` → backup + counts; then the same with `--yes`. Copy the backup file off this machine.
4. Push the one-learner code (maintenance stays on). Once the content for the retake is ready: set
   `LEARNER_1_EXAM_DATE` (or `EXAM_DATE` in code), turn maintenance off, redeploy.
5. Reopening (R20 and R25, exam Sat 2027-01-16, now `EXAM_DATE` in code): push steps 1 and 2; in Vercel delete
   `LEARNER_1_EXAM_DATE` if set (or set it to `2027-01-16`), leave `TUTOR` unset (off), then delete `MAINTENANCE` (or
   set it to `0`) and redeploy. Give her the new passphrase. Her settings were reset: the daily minutes default to
   45 — she should pick 90 in Nastavení (60 at the least; R25).

## Danča back (2026-12-18)

1. Vercel → Environment Variables (Production): set `LEARNER_2_PASSPHRASE` — a new one, different from Lucka's and the
   admin's. Optional `LEARNER_2_EXAM_DATE` (default: the same `EXAM_DATE` as Lucka; she passed, so it only sets her
   pace).
2. Push the code, or redeploy if it is already live (a changed variable needs a new deployment).
3. Give her the passphrase. She starts from zero (her study data was reset on 2026-12-16): daily minutes default to 45.
   Her reports from before are still in `reports`; the open ones keep hiding those items for her until resolved.

## Tutor chat (2026-12-18; the correction after an answer since 2026-12-23)

The "Zeptat se" chat and the correction under an answer run on the owner's personal Anthropic Console account, not on
the company plan Claude Code uses. Both are behind `TUTOR`; recall first (the question before its options) is not, it
is always on.

1. **Console** (platform.claude.com, personal account): prepaid credit and a monthly spend limit (start around $40).
   A message costs roughly 3–10 cents (the first in a conversation more: it writes the topic to the cache; the eval
   report shows the real figures). Each learner has 40 messages and 60 corrections a day, which caps the worst case
   near $20 a day for both; a usual study day is far below (a correction comes only after a wrong answer, a guess,
   "Nevím" or her own words). At the limit
   the replies fail ("Odpověď se nepodařilo načíst.") until it is raised. Two API keys: one for Vercel, one for local
   evals — each can be revoked alone.
2. **Local key:** in `.env.local` as `ANTHROPIC_API_KEY=…` (gitignored). Never `export` it in a shell: Claude Code
   may use an exported key instead of its own login. `pnpm tutor:eval` shows the estimate; `--yes` runs it and writes
   `reports/tutor-eval.md` to read through.
3. **Vercel → Environment Variables (Production):** `ANTHROPIC_API_KEY` (the Vercel key) and `TUTOR=admin`. Redeploy.
   Try it in the admin preview (Obsah → a point → "Vyzkoušet": answer wrong, guess, type your own words or "Nevím" →
   the correction; then "Zeptat se"). Stored as `admin`, never under a learner. Revize offers "Zeptat se" but no
   correction (it shows the options at once).
4. When it answers well: tell the learners the owner can read their chats (admin, under each learner), then
   `TUTOR=on` and redeploy. Off again: `TUTOR=off` (or remove the key), redeploy.
5. Never set `TUTOR_FAKE` in Vercel (the scripted model is refused on production anyway).

Flagged replies: in the admin overview, "Rozhovory" (a flagged reply has a red line), or Neon:
`SELECT * FROM tutor_messages WHERE flagged_at IS NOT NULL ORDER BY created_at DESC;`

## Known limits

- Login is a passphrase per learner with a small delay after a wrong attempt; no lockout. Use strong passphrases.
- No offline install (PWA); the in-page outbox keeps answers given during short connection drops.
