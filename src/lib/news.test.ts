import { describe, expect, it } from "vitest";
import { pendingNews, NEWS, newsContext, startedAt, text, type NewsContext, type NewsItem } from "./news";
import { EXAM_RULE, guideFor, guideInMenu, HOW_IT_WORKS } from "./guide";
import { plainText, richParagraphs } from "./rich";
import type { PointWithTopic } from "@/content/schema";
import type { PointState } from "@/engine/types";

const item = (id: string, date: string): NewsItem => ({ id, date, title: id, body: "", button: "ok" });
const list = [item("a", "2026-11-20"), item("b", "2026-11-25")];

describe("news notices", () => {
  it("shows the newest one she hasn't dismissed", () => {
    expect(pendingNews(list, [], "2026-11-01T10:00:00Z")?.id).toBe("b");
    expect(pendingNews(list, ["b"], "2026-11-01T10:00:00Z")?.id).toBe("a");
    expect(pendingNews(list, ["a", "b"], "2026-11-01T10:00:00Z")).toBeNull();
  });

  it("skips notices about changes from before she started, and shows nothing to someone who hasn't started", () => {
    expect(pendingNews(list, [], "2026-11-22T10:00:00Z")?.id).toBe("b");
    expect(pendingNews(list, ["b"], "2026-11-22T10:00:00Z")).toBeNull(); // "a" predates her start
    expect(pendingNews(list, [], "2026-11-26T08:00:00Z")).toBeNull();
    expect(pendingNews(list, [], null)).toBeNull();
  });

  it("has unique ids and real dates", () => {
    expect(new Set(NEWS.map((n) => n.id)).size).toBe(NEWS.length);
    for (const n of NEWS) expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("knows when she started (her earliest introduction)", () => {
    const met = (at: string) => ({ introducedAt: at }) as PointState;
    const states = new Map([
      ["p2", met("2026-11-24T18:00:00Z")],
      ["p1", met("2026-11-22T09:00:00Z")],
      ["p3", { introducedAt: null } as unknown as PointState],
    ]);
    expect(startedAt(states)).toBe("2026-11-22T09:00:00Z");
    expect(startedAt(new Map())).toBeNull();
  });

  it("has no guide page at the moment; a page stays in the menu until the day before the exam", () => {
    expect(guideFor("l1")).toBeNull();
    expect(guideInMenu("l1", "2027-01-30", new Date("2027-01-29T10:00:00Z"))).toBeNull();
    const page = { title: "Jak na to", short: "Jak na to", lead: "", sections: [] };
    expect(guideInMenu("l1", "2027-01-30", new Date("2027-01-29T10:00:00Z"), page)).toBe(page);
    expect(guideInMenu("l1", "2027-01-30", new Date("2027-01-30T10:00:00Z"), page)).toBeNull();
  });

  it("the reusable guide texts use her live numbers and explain the cutoff", () => {
    const ctx: NewsContext = { keyLeft: 96, keyTotal: 186, newDays: 4, lastNewDay: "středy", reviewDays: "čtvrtek", examAdj: "páteční", week: 269 };
    for (const c of [ctx, { ...ctx, keyLeft: 0, newDays: 0, lastNewDay: null }]) {
      for (const p of [EXAM_RULE, ...HOW_IT_WORKS.paragraphs]) {
        const t = plainText(text(p, c));
        expect(text(p, c)).not.toMatch(/undefined|NaN|null/);
        // Markup is never left half-open (it would show as literal brackets or stars).
        expect(t).not.toMatch(/\[\[|\]\]|\*\*/);
        // Naming the cutoff also says why (Thursday is for review before Friday's exam).
        if (t.includes("do středy")) expect(t).toMatch(/čtvrtek.*před páteční zkouškou/i);
      }
    }
    for (const n of NEWS) expect(plainText(text(n.body, ctx))).not.toMatch(/\[\[|\]\]|\*\*|undefined|NaN/);
  });

  it("counts key points left, the last day with new material and the week's answers", () => {
    const pt = (id: string, tier: "A" | "B") => ({ id, tier }) as PointWithTopic;
    const met = { introducedAt: "2026-11-25T10:00:00Z" } as PointState;
    const c = newsContext({
      points: [pt("a1", "A"), pt("a2", "A"), pt("b1", "B")],
      states: new Map([["a1", met]]),
      answersByDay: { "2026-11-28": 78, "2026-11-24": 70, "2026-11-20": 500 },
      examDate: "2026-12-04",
      now: new Date("2026-11-29T09:00:00Z"), // Sunday morning
    });
    // New material until Wednesday (one review day before a Friday exam): Sun–Wed = 4 days.
    expect(c).toMatchObject({
      keyLeft: 1,
      keyTotal: 2,
      newDays: 4,
      lastNewDay: "středy",
      reviewDays: "čtvrtek",
      examAdj: "páteční",
      week: 148,
    });
    // Thursday, the review day, brings no new material.
    expect(newsContext({ points: [], states: new Map(), answersByDay: {}, examDate: "2026-12-04", now: new Date("2026-12-03T09:00:00Z") })).toMatchObject({
      newDays: 0,
      lastNewDay: null,
    });
  });
});

describe("light markup in texts to the learners", () => {
  it("splits paragraphs and marks app elements and bold", () => {
    expect(richParagraphs("Jdi na [[Dnes]] → [[Začít]].\n\nTo je **důležité**!")).toEqual([
      [
        { kind: "text", value: "Jdi na " },
        { kind: "ui", value: "Dnes" },
        { kind: "text", value: " → " },
        { kind: "ui", value: "Začít" },
        { kind: "text", value: "." },
      ],
      [
        { kind: "text", value: "To je " },
        { kind: "bold", value: "důležité" },
        { kind: "text", value: "!" },
      ],
    ]);
    expect(plainText("[[Pokračovat dál]] a **tuky**")).toBe("Pokračovat dál a tuky");
    expect(richParagraphs("  \n\n jen text ")).toEqual([[{ kind: "text", value: "jen text" }]]);
  });
});
