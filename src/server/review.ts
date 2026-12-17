import "server-only";
/**
 * Content review — the admin's only writable data (table content_review): which content items the reviewer has
 * looked at, per version, and the notes on them. Nothing here touches learner data; learner tables stay read-only for
 * the admin (admin.ts, readOnly). What counts as new or changed: src/lib/review.ts.
 */
import raw from "../../content/review-baseline.json";
import { content, pointsById, topicsById } from "@/lib/content";
import { itemKey, reviewItems, statusOf, type ItemRef, type ItemStatus, type Look, type ReviewItem, type Snapshot } from "@/lib/review";
import { getDb, type Db } from "./db";

const baseline: Record<string, string> = (raw as { items: Record<string, string> }).items;

let items: ReviewItem[] | undefined;
let byKey: Map<string, ReviewItem> | undefined;

/** Everything reviewable in this deployment's content, in study order (computed once). */
export function currentItems(): ReviewItem[] {
  items ??= reviewItems(content.points, new Map(content.topics.map((t) => [t.id, t.order])));
  return items;
}

export const currentItem = (ref: ItemRef) => (byKey ??= new Map(currentItems().map((i) => [i.key, i]))).get(itemKey(ref));

/** The item as it is now, kept with a note (so the note still shows what it was about after the item changes). */
export function snapshotOf(ref: ItemRef): Snapshot | undefined {
  const p = pointsById.get(ref.pointId);
  if (!p) return undefined;
  const where = { topic: topicsById.get(p.topicId)?.title ?? p.topicId, point: p.title };
  if (!ref.exerciseId) return { ...where, kind: "intro", title: p.title };
  const exercise = p.exercises.find((e) => e.id === ref.exerciseId);
  return exercise && { ...where, kind: "exercise", exercise };
}

export type ReviewRow = Look & { id: number; tags: string[]; snapshot: Snapshot | null; createdAt: string; sentAt: string | null };

type Raw = {
  id: number;
  point_id: string;
  exercise_id: string;
  hash: string;
  note: string | null;
  tags: string[] | null;
  snapshot: Snapshot | null;
  created_at: string | Date;
  sent_at: string | Date | null;
  resolved_at: string | Date | null;
};
const iso = (d: string | Date | null) => (d === null ? null : new Date(d).toISOString());

export async function listLooks(db?: Db): Promise<ReviewRow[]> {
  const rows = await (db ?? (await getDb())).query<Raw>(
    "SELECT id, point_id, exercise_id, hash, note, tags, snapshot, created_at, sent_at, resolved_at FROM content_review ORDER BY id",
  );
  return rows.map((r) => ({
    id: r.id,
    pointId: r.point_id,
    exerciseId: r.exercise_id,
    hash: r.hash,
    note: r.note,
    tags: r.tags ?? [],
    snapshot: r.snapshot,
    createdAt: iso(r.created_at)!,
    sentAt: iso(r.sent_at),
    resolvedAt: iso(r.resolved_at),
  }));
}

/** Each current item with its status against the baseline and the looks stored for it. */
export function withStatus(looks: ReviewRow[]): { item: ReviewItem; status: ItemStatus; looks: ReviewRow[] }[] {
  const byItem = new Map<string, ReviewRow[]>();
  for (const l of looks) {
    const k = itemKey(l);
    byItem.set(k, [...(byItem.get(k) ?? []), l]);
  }
  return currentItems().map((item) => {
    const mine = byItem.get(item.key) ?? [];
    return { item, status: statusOf(item, baseline[item.key], mine), looks: mine };
  });
}

/**
 * Marked fine in this version. Open notes on earlier versions are resolved with it — the change answered them — and
 * remember this row, so undoing it (`removeLook`) reopens them.
 */
export async function markFine(ref: ItemRef, hash: string): Promise<number> {
  const [row] = await (await getDb()).query<{ id: number }>(
    `WITH ins AS (INSERT INTO content_review (point_id, exercise_id, hash) VALUES ($1, $2, $3) RETURNING id),
          upd AS (UPDATE content_review SET resolved_at = now(), resolved_by = (SELECT id FROM ins)
                  WHERE point_id = $1 AND exercise_id = $2 AND note IS NOT NULL AND resolved_at IS NULL AND hash <> $3)
     SELECT id FROM ins`,
    [ref.pointId, ref.exerciseId, hash],
  );
  return row.id;
}

export async function addNote(ref: ItemRef, hash: string, note: string, tags: string[], snapshot: Snapshot): Promise<number> {
  const [row] = await (await getDb()).query<{ id: number }>(
    "INSERT INTO content_review (point_id, exercise_id, hash, note, tags, snapshot) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb) RETURNING id",
    [ref.pointId, ref.exerciseId, hash, note, JSON.stringify(tags), JSON.stringify(snapshot)],
  );
  return row.id;
}

/** Undo a "fine" (reopening the notes it resolved) or delete a note. */
export async function removeLook(id: number): Promise<boolean> {
  const rows = await (await getDb()).query(
    `WITH reopened AS (UPDATE content_review SET resolved_at = NULL, resolved_by = NULL WHERE resolved_by = $1)
     DELETE FROM content_review WHERE id = $1 RETURNING id`,
    [id],
  );
  return rows.length > 0;
}

const ids = (list: number[]) => JSON.stringify(list);

/** Notes handed to the author (copied for Claude) — or taken back. */
export async function setSent(list: number[], sent: boolean): Promise<void> {
  await (await getDb()).query(
    `UPDATE content_review SET sent_at = CASE WHEN $2::boolean THEN coalesce(sent_at, now()) END
     WHERE note IS NOT NULL AND id IN (SELECT jsonb_array_elements_text($1::jsonb)::int)`,
    [ids(list), sent],
  );
}

export async function setResolved(list: number[], resolved: boolean): Promise<void> {
  await (await getDb()).query(
    `UPDATE content_review SET resolved_at = CASE WHEN $2::boolean THEN coalesce(resolved_at, now()) END, resolved_by = NULL
     WHERE note IS NOT NULL AND id IN (SELECT jsonb_array_elements_text($1::jsonb)::int)`,
    [ids(list), resolved],
  );
}
