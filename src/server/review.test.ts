import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

// In-memory embedded Postgres; must be set before the store opens the database.
process.env.PGLITE_DIR = "memory://";
const review = await import("./review");
const { getDb } = await import("./db");

const learnerTables = ["events", "point_state", "reports", "settings", "activity"];
const counts = async () => {
  const db = await getDb();
  return Object.fromEntries(await Promise.all(learnerTables.map(async (t) => [t, (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`))[0].n])));
};

describe("content review store", () => {
  const items = review.currentItems();
  const item = items.find((i) => i.exerciseId)!;
  const ref = { pointId: item.pointId, exerciseId: item.exerciseId };
  const status = async () => (review.withStatus(await review.listLooks())).find((x) => x.item.key === item.key)!.status;
  let before: Record<string, number>;

  beforeAll(async () => {
    before = await counts();
  });

  it("a mark or a note counts as looked at in that version; a note keeps what the item looked like", async () => {
    const id = await review.addNote(ref, item.hash, "Dvě odpovědi sedí.", ["Víc správných"], review.snapshotOf(ref)!);
    const s = await status();
    expect(s.reviewed).toBe(true);
    expect(s.openNotes).toBe(1);
    const row = (await review.listLooks()).find((l) => l.id === id)!;
    expect(row).toMatchObject({ note: "Dvě odpovědi sedí.", tags: ["Víc správných"], sentAt: null, resolvedAt: null });
    expect(row.snapshot).toMatchObject({ kind: "exercise", exercise: { id: item.exerciseId } });
  });

  it("'fine' on a changed version resolves earlier notes; undoing it reopens them", async () => {
    // A note on an older version of the item (as if the content changed since).
    const old = await review.addNote(ref, "older-version", "Nejasné zadání.", [], review.snapshotOf(ref)!);
    const fine = await review.markFine(ref, item.hash);
    const resolved = (await review.listLooks()).find((l) => l.id === old)!;
    expect(resolved.resolvedAt).not.toBeNull();
    // A note on the current version is not answered by a change, so it stays open.
    expect((await status()).openNotes).toBe(1);

    expect(await review.removeLook(fine)).toBe(true);
    expect((await review.listLooks()).find((l) => l.id === old)!.resolvedAt).toBeNull();
    expect(await review.removeLook(fine)).toBe(false);
  });

  it("notes are handed over and resolved by hand; marks are never touched by that", async () => {
    const note = await review.addNote(ref, item.hash, "Překlep.", ["Čeština"], review.snapshotOf(ref)!);
    const mark = await review.markFine(ref, item.hash);
    await review.setSent([note, mark], true);
    await review.setResolved([note, mark], true);
    const rows = await review.listLooks();
    expect(rows.find((l) => l.id === note)).toMatchObject({ sentAt: expect.any(String), resolvedAt: expect.any(String) });
    expect(rows.find((l) => l.id === mark)).toMatchObject({ sentAt: null, resolvedAt: null });
    await review.setResolved([note], false);
    expect((await review.listLooks()).find((l) => l.id === note)!.resolvedAt).toBeNull();
  });

  it("no learner data is read or written: every statement in the review store names only content_review", async () => {
    expect(await counts()).toEqual(before);
    const src = readFileSync("src/server/review.ts", "utf8");
    const ctes = new Set([...src.matchAll(/\b([a-z_]+)\s+AS\s+\(/gi)].map((m) => m[1])); // WITH ins AS (…)
    const tables = [...src.matchAll(/\b(?:FROM|INTO|UPDATE|JOIN)\s+([a-z_]+)/gi)].map((m) => m[1]).filter((t) => !ctes.has(t));
    expect(tables.length).toBeGreaterThan(0);
    expect(new Set(tables)).toEqual(new Set(["content_review"]));
  });
});
