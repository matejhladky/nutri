import { describe, expect, it } from "vitest";
import { pendingNews, NEWS, newsContext, newsFor, startedAt, text, type NewsContext, type NewsItem } from "./news";
import { GUIDE_HREF, guideFor, guideInMenu } from "./guide";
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

  it("Lucka with nothing closed: the Thursday tip, her tempo notice, then the formula notice, then nothing", () => {
    const l1 = newsFor("l1");
    const since = "2026-11-24T18:00:00Z";
    expect(pendingNews(l1, [], since)?.id).toBe("2026-12-03-tip-l1");
    expect(pendingNews(l1, ["2026-12-03-tip-l1"], since)?.id).toBe("2026-11-29-tempo");
    expect(pendingNews(l1, ["2026-12-03-tip-l1", "2026-11-29-tempo"], since)?.id).toBe("2026-11-25-vzorce");
    expect(pendingNews(l1, ["2026-12-03-tip-l1", "2026-11-29-tempo", "2026-11-25-vzorce"], since)).toBeNull();
  });

  it("the Thursday tips: one per learner, two answers that both close it; Danča's names her missing key points live", () => {
    for (const l of ["l1", "l2"] as const) {
      const tip = newsFor(l).find((n) => n.id.startsWith("2026-12-03-tip"))!;
      expect(tip.id).toBe(`2026-12-03-tip-${l}`);
      expect([tip.button, tip.altButton]).toEqual(["Rozkaz!", "Starej se o sebe"]);
    }
    const danca = NEWS.find((n) => n.id === "2026-12-03-tip-l2")!;
    const ctx = { keyLeft: 3 } as NewsContext;
    const body = (keyLeft: number) => plainText(text(danca.body, { ...ctx, keyLeft }));
    expect(body(3)).toContain("jsou v něm tvoje poslední 3 klíčové poznatky.");
    expect(body(1)).toContain("je v něm tvůj poslední klíčový poznatek.");
    expect(body(0)).toContain("Ideálně nejdřív dokonči denní plán.");
    expect(body(0)).not.toMatch(/tvoje poslední|tvůj poslední/);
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

  it("a personal notice reaches only its learner; a general one reaches both", () => {
    const l1 = newsFor("l1").map((n) => n.id);
    const l2 = newsFor("l2").map((n) => n.id);
    expect(l1).toContain("2026-11-29-tempo");
    expect(l1).not.toContain("2026-11-29-temata");
    expect(l2).toContain("2026-11-29-temata");
    expect(l2).not.toContain("2026-11-29-tempo");
    for (const ids of [l1, l2]) expect(ids).toContain("2026-11-25-vzorce");
    // Both personal notices link to her "Jak na to do soboty" page, which each of them has.
    for (const id of ["2026-11-29-tempo", "2026-11-29-temata"]) expect(NEWS.find((n) => n.id === id)?.link?.href).toBe(GUIDE_HREF);
    for (const l of ["l1", "l2"] as const) expect(guideFor(l)?.title).toBe("Jak na to do soboty");
  });

  it("her page stays in the menu until the day before the exam", () => {
    expect(guideInMenu("l1", "2026-12-04", new Date("2026-12-03T10:00:00Z"))).not.toBeNull();
    expect(guideInMenu("l1", "2026-12-04", new Date("2026-12-04T10:00:00Z"))).toBeNull();
  });

  it("texts use her live numbers", () => {
    const lucka = NEWS.find((n) => n.id === "2026-11-29-tempo")!;
    const ctx: NewsContext = {
      keyLeft: 96,
      keyTotal: 186,
      newDays: 4,
      lastNewDay: "středy",
      reviewDays: "čtvrtek",
      examAdj: "páteční",
      week: 269,
      buddy: { label: "Danča", week: 564 },
    };
    expect(text(lucka.title, ctx)).toBe("Do středy to chce přidat");
    const body = (c: NewsContext) => plainText(text(lucka.body, c));
    // The cutoff is explained, so "do středy" can't read as a mistaken exam date.
    expect(body(ctx)).toContain("chybí ti ještě 96 klíčových poznatků a nové věci appka přidává jen do středy. Čtvrtek už patří opakování před páteční zkouškou.");
    // A word about Témata, with the other learner as the example (generic without one); no tease about her numbers.
    expect(body(ctx)).toContain("Jen pozor na Témata: Danča přes ně projíždí celé kapitoly");
    expect(body({ ...ctx, buddy: null })).toContain("kdo přes ně projíždí celé kapitoly");
    expect(body(ctx)).not.toContain("564");
    // No "chybí" once nothing is missing.
    expect(body({ ...ctx, keyLeft: 0 })).not.toContain("chybí ti");
    expect(text(lucka.title, { ...ctx, newDays: 0, lastNewDay: null })).toBe("Do zkoušky to chce přidat");
    expect(body({ ...ctx, newDays: 0, lastNewDay: null })).not.toContain("už patří opakování");
    // Every page text that names the cutoff also says why (Thursday is for review before Friday's exam).
    for (const l of ["l1", "l2"] as const)
      for (const p of guideFor(l)!.sections.flatMap((s) => s.paragraphs).concat(guideFor(l)!.more?.paragraphs ?? [])) {
        const t = plainText(text(p, ctx));
        if (t.includes("do středy") && !t.startsWith("Lehčí dny")) expect(t).toMatch(/čtvrtek.*před páteční zkouškou/i);
      }
    for (const l of ["l1", "l2"] as const) {
      const g = guideFor(l)!;
      for (const p of [g.lead, ...g.sections.flatMap((s) => s.paragraphs), ...(g.more?.paragraphs ?? [])]) {
        expect(text(p, ctx)).not.toMatch(/undefined|NaN|null/);
        // Markup is never left half-open (it would show as literal brackets or stars).
        expect(plainText(text(p, ctx))).not.toMatch(/\[\[|\]\]|\*\*/);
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
      buddy: { label: "Danča", labelWith: "Dančou", answers: 0, extra: 0, planDone: false, days7: 5, week: 564 },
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
      buddy: { label: "Danča", week: 564 },
    });
    // Thursday, the review day, brings no new material.
    expect(newsContext({ points: [], states: new Map(), answersByDay: {}, buddy: null, examDate: "2026-12-04", now: new Date("2026-12-03T09:00:00Z") })).toMatchObject({
      newDays: 0,
      lastNewDay: null,
      buddy: null,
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
