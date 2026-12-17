import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ContentBundle, Exercise, PointWithTopic } from "@/content/schema";
import { exportNotes, hashOf, reviewItems, statusLabel, statusOf, toReview, type Look, type NoteForExport, type ReviewItem } from "./review";

const choice = (id: string, prompt = "Kde se vstřebává nejvíce železa?"): Exercise => ({
  id,
  type: "choice",
  version: 1,
  prompt,
  multiple: false,
  options: [
    { text: "V dvanáctníku", correct: true },
    { text: "V žaludku", correct: false },
    { text: "V tlustém střevě", correct: false },
    { text: "V ústech", correct: false },
  ],
});
const numeric = { id: "vypocet", type: "numeric", version: 1, prompt: "Spočítej BMR.", formula: "1", params: {}, unit: "kcal", tolerance: { abs: 1 }, decimals: 0 } as unknown as Exercise;
const point = (id: string, topicId: string, order: number, exercises: Exercise[]): PointWithTopic =>
  ({
    id,
    topicId,
    order,
    title: `Bod ${id}`,
    kind: "fact",
    tier: "A",
    status: "course",
    safety: false,
    criteria: ["1f"],
    source: { pages: [12] },
    explanation: "Výklad, který čte.",
    prereqs: [],
    confusableWith: [],
    exercises,
  }) as PointWithTopic;

describe("review items", () => {
  it("hash: the same content gives the same hash whatever the key order; any change gives another", () => {
    expect(hashOf({ a: 1, b: [1, 2], c: undefined })).toBe(hashOf({ b: [1, 2], a: 1 }));
    expect(hashOf(choice("c1"))).not.toBe(hashOf(choice("c1", "Kde se vstřebává nejméně železa?")));
    expect(hashOf([1, 2])).not.toBe(hashOf([2, 1]));
  });

  it("study order — topic, point, Výklad before its questions; calculations and calculation-only points left out", () => {
    const items = reviewItems(
      [point("b.one", "b", 0, [choice("c1")]), point("a.two", "a", 1, [choice("c1"), numeric]), point("a.one", "a", 0, [choice("c1")]), point("a.calc", "a", 2, [numeric])],
      new Map([
        ["a", 0],
        ["b", 1],
      ]),
    );
    expect(items.map((i) => i.key)).toEqual(["a.one", "a.one/c1", "a.two", "a.two/c1", "b.one", "b.one/c1"]);
  });

  it("the real content: every Výklad she can read and every question she can be asked", () => {
    const b = JSON.parse(readFileSync("src/generated/content.json", "utf8")) as ContentBundle;
    const items = reviewItems(b.points, new Map(b.topics.map((t) => [t.id, t.order])));
    const asked = b.points.flatMap((p) => p.exercises).filter((e) => e.type !== "numeric").length;
    expect(items.filter((i) => i.exerciseId).length).toBe(asked);
    expect(items.some((i) => i.pointId === "en.bmr-harris")).toBe(false); // only a calculation: never shown
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
  });
});

describe("what is to review", () => {
  const item: ReviewItem = { pointId: "p", exerciseId: "c1", key: "p/c1", topicId: "t", hash: "h2" };
  const look = (hash: string, note: string | null = null, resolvedAt: string | null = null): Look => ({ pointId: "p", exerciseId: "c1", hash, note, resolvedAt });

  it("new and changed items are to review until looked at in their current version", () => {
    expect(toReview(statusOf(item, undefined, []))).toBe(true);
    expect(statusLabel(statusOf(item, undefined, []))).toBe("Nové");
    expect(toReview(statusOf(item, "h1", []))).toBe(true);
    expect(statusLabel(statusOf(item, "h1", []))).toBe("Upraveno");
    expect(toReview(statusOf(item, "h2", []))).toBe(false); // unchanged since the baseline
    expect(toReview(statusOf(item, "h1", [look("h2")]))).toBe(false); // marked fine
    expect(toReview(statusOf(item, undefined, [look("h2", "Nejasné")]))).toBe(false); // a note counts as looked at
  });

  it("an item changed after it was looked at comes back — marked as changed after a note when there was one", () => {
    const afterFine = statusOf(item, "h2", [look("h1")]);
    expect(toReview(afterFine)).toBe(true);
    expect(statusLabel(afterFine)).toBe("Upraveno");
    const afterNote = statusOf(item, "h2", [look("h1", "Dvě správné odpovědi")]);
    expect(toReview(afterNote)).toBe(true);
    expect(statusLabel(afterNote)).toBe("Upraveno po připomínce");
    expect(afterNote.openNotes).toBe(1);
    expect(statusOf(item, "h2", [look("h1", "x", "2026-12-18T10:00:00Z"), look("h2")]).openNotes).toBe(0);
  });
});

describe("notes for the author", () => {
  const where = { topic: "Minerální látky", point: "Železo – vstřebávání" };
  const note = (over: Partial<NoteForExport>): NoteForExport => ({
    pointId: "min.zelezo",
    exerciseId: "c1",
    note: "Dvanáctník i horní jejunum – dvě správné?",
    tags: ["Víc správných"],
    snapshot: { ...where, kind: "exercise", exercise: choice("c1") },
    changedSince: false,
    gone: false,
    ...over,
  });

  it("each note says where it is, what the item looked like, and what was wrong", () => {
    const text = exportNotes(
      [note({}), note({ exerciseId: "", note: "Chybí měď.", tags: [], snapshot: { ...where, kind: "intro", title: where.point }, changedSince: true })],
      "18. 12. 2026",
    );
    expect(text).toBe(
      [
        "Připomínky k obsahu Nutri (2, 18. 12. 2026)",
        "",
        "1. min.zelezo › c1 (výběr) — Minerální látky › Železo – vstřebávání",
        "   Otázka: Kde se vstřebává nejvíce železa?",
        "     ✓ V dvanáctníku",
        "     ✗ V žaludku",
        "     ✗ V tlustém střevě",
        "     ✗ V ústech",
        "   Připomínka [Víc správných]: Dvanáctník i horní jejunum – dvě správné?",
        "",
        "2. min.zelezo › výklad — Minerální látky › Železo – vstřebávání",
        "   Připomínka: Chybí měď.",
        "   (Od připomínky už upraveno.)",
      ].join("\n"),
    );
  });

  it("a case lists its steps; a removed item says so; a tag alone is a note", () => {
    const b = JSON.parse(readFileSync("src/generated/content.json", "utf8")) as ContentBundle;
    const kase = b.points.find((p) => p.id === "kaz.redukce-sedava")!.exercises.find((e) => e.type === "case")!;
    const text = exportNotes([note({ exerciseId: kase.id, snapshot: { ...where, kind: "exercise", exercise: kase }, note: "", tags: ["Nejasné zadání"], gone: true })], "1. 1. 2027");
    expect(text).toContain("(modelový případ)");
    expect(text).toMatch(/\n {3}Případ: .+\n {5}1\. /);
    expect(text).toContain("(spočítané)"); // a calculation step comes worked out
    expect(text).toContain("Připomínka [Nejasné zadání]: (bez textu)");
    expect(text).toContain("(Tahle položka už v obsahu není.)");
  });
});
