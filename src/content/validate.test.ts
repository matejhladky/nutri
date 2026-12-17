import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadContentFiles, validateContent, checkAnchors, normalizeForMatch, bundle } from "./validate";
import { emphasisIn } from "./style";
import type { TopicFile } from "./schema";

describe("real content", () => {
  it("loads and passes integrity validation", () => {
    const { criteria, topics, issues } = loadContentFiles();
    expect(issues).toEqual([]);
    expect(validateContent(criteria, topics).filter((i) => i.level === "error")).toEqual([]);
    const b = bundle(criteria, topics);
    expect(b.points.length).toBeGreaterThan(0);
    expect(new Set(b.points.map((p) => p.id)).size).toBe(b.points.length);
  });

  it("marks the points tested in the written test (any criterion with method P)", () => {
    const { criteria, topics } = loadContentFiles();
    const byId = new Map(bundle(criteria, topics).points.map((p) => [p.id, p]));
    expect(byId.get("telo.traveni-sacharidu")?.written).toBe(true); // 2a
    expect(byId.get("pot.etiketa-povinne")?.written).toBe(true); // 9a (oral) + 4c (written)
    expect(byId.get("en.bmr-mifflin")?.written).toBe(false); // 5e: practical and oral only
  });
});

describe("questions are plain sentences", () => {
  it("flags words in capitals and markup, not abbreviations, codes or placeholders", () => {
    expect(emphasisIn("Která z těchto látek NENÍ esenciální živinou?")).toEqual(["NENÍ"]);
    expect(emphasisIn("Který orgán NEtvoří enzymy?")).toEqual(["NEtvoří"]);
    expect(emphasisIn("Co platí **vždy**?")).toEqual(["**", "**"]);
    expect(emphasisIn("Kdy <u>nikdy</u> nepoužiješ BMI?")).toEqual(["<u>", "</u>"]);
    expect(emphasisIn("BMI, WHR a CO₂ u klientky s HbA1c 6 % ({weight} kg, {proteinPerKg} g/kg) podle Katch-McArdle?")).toEqual([]);
    expect(emphasisIn("Která látka není výchozí látkou glukoneogeneze?")).toEqual([]);
  });

  it("an emphasised question fails the build, in a case step too", () => {
    const { criteria } = loadContentFiles();
    const errs = (exercises: TopicFile["points"][number]["exercises"]) =>
      validateContent(criteria, [topic("x", { exercises })]).filter((i) => i.message.includes("reads as emphasis"));
    expect(errs([{ id: "c", version: 1, type: "choice", multiple: false, prompt: "Co NEPLATÍ?", options: [{ text: "a", correct: true }, { text: "b", correct: false, why: "b" }] }])).toHaveLength(1);
    const step = (prompt: string) => ({ type: "choice" as const, prompt, multiple: false, options: [{ text: "a", correct: true }, { text: "b", correct: false, why: "b" }] });
    const steps = [step("Co uděláš nejdřív?"), step("Co VŽDY uděláš?")];
    expect(errs([{ id: "k", version: 1, type: "case", prompt: "Klientka.", params: {}, steps }]).map((e) => e.message)).toEqual([
      'step 2: "VŽDY" reads as emphasis — write the question as a plain sentence (a real abbreviation goes into src/content/style.ts)',
    ]);
  });
});

const topic = (anchor: string, overrides: Partial<TopicFile["points"][number]> = {}): { file: string; data: TopicFile } => ({
  file: "t.yaml",
  data: {
    topic: { id: "t", title: "T", chapter: 1, pages: [1, 2], summary: "Shrnutí tématu.", order: 1 },
    points: [
      {
        id: "t.p",
        title: "P",
        kind: "fact",
        tier: "A",
        safety: false,
        status: "course",
        criteria: ["1c"],
        source: { pages: [1], anchor },
        explanation: "Vysvětlení bodu.",
        prereqs: [],
        confusableWith: [],
        exercises: [
          { id: "c", version: 1, type: "choice", multiple: false, prompt: "Otázka?", options: [{ text: "a", correct: true }, { text: "b", correct: true }] },
        ],
        ...overrides,
      },
    ],
  },
});

describe("validators catch problems", () => {
  const { criteria } = loadContentFiles();

  it("single-choice with two correct options is an error", () => {
    const errs = validateContent(criteria, [topic("x")]).filter((i) => i.level === "error");
    expect(errs.some((e) => e.message.includes("exactly 1 correct"))).toBe(true);
  });

  it("disputed point without a note is an error; unknown criterion too", () => {
    const errs = validateContent(criteria, [topic("x", { status: "course-disputed", criteria: ["99z"] })]);
    expect(errs.some((e) => e.message.includes("requires a note"))).toBe(true);
    expect(errs.some((e) => e.message.includes("unknown criterion"))).toBe(true);
  });

  it("anchor check finds real phrases (modulo whitespace/bullets) and rejects invented ones", () => {
    const dir = mkdtempSync(join(tmpdir(), "nutri-pages-"));
    writeFileSync(join(dir, "001.txt"), "●​ Sacharidy jsou\n   hlavní   zdroj energie.\n");
    expect(checkAnchors([topic("sacharidy jsou hlavní zdroj")], dir)).toEqual([]);
    const bad = checkAnchors([topic("bílkoviny jsou hlavní zdroj")], dir);
    expect(bad[0]?.level).toBe("error");
  });

  it("normalizeForMatch collapses whitespace and strips bullets", () => {
    expect(normalizeForMatch("●​  A\n  b ")).toBe("a b");
  });
});
