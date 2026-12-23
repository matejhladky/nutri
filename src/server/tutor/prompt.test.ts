import { describe, expect, it } from "vitest";
import { pointsById, topicsById } from "@/lib/content";
import { CORRECTION_REQUEST, tutorAnswer, wantsCorrection, type TutorContext } from "@/lib/tutor";
import { checkContext, situation, STATIC_BLOCK, systemPrompt } from "./prompt";

const P = "pot.alergeny"; // disputed point: choice "jak", reveal "stopy", explain "vyklad"
const point = pointsById.get(P)!;
const choice = point.exercises.find((e) => e.id === "jak")!;
if (choice.type !== "choice") throw new Error("fixture changed: pot.alergeny › jak is no longer a choice");
const right = choice.options.findIndex((o) => o.correct);
const wrong = choice.options.findIndex((o) => !o.correct);
const text = (ctx: TutorContext) =>
  systemPrompt(ctx)
    .map((b) => b.text)
    .join("\n\n");

describe("tutor prompt", () => {
  it("is the same, byte for byte, every time it is built for a context (the cache and the history rely on it)", () => {
    const ctx: TutorContext = { pointId: P, place: "exercise", exerciseId: "jak", answer: { type: "choice", selected: [wrong], guessed: false } };
    expect(JSON.stringify(systemPrompt(ctx))).toBe(JSON.stringify(systemPrompt(structuredClone(ctx))));
  });

  it("goes from the most shared block to the least: instructions, the topic, the point", () => {
    const blocks = systemPrompt({ pointId: P, place: "intro" });
    expect(blocks.map((b) => !!b.cache)).toEqual([true, true, false]);
    expect(blocks[0].text).toBe(STATIC_BLOCK);
    expect(blocks[0].text).toContain("Write in Czech");
    // Every point of the topic, as the app explains it.
    const topic = topicsById.get(point.topicId)!;
    expect(blocks[1].text).toContain(topic.title);
    expect(blocks[1].text).toContain(point.explanation);
    // The point she asks about, with the course answers of its questions.
    expect(blocks[2].text).toContain(`"${point.title}"`);
    expect(blocks[2].text).toContain(`${choice.options[right].text} [right]`);
  });

  it("carries the three-part note of a disputed point", () => {
    expect(point.status).toBe("course-disputed");
    expect(text({ pointId: P, place: "topic" })).toContain(point.note!.replace(/\*\*/g, "").slice(0, 60));
  });

  it("includes related points from other topics", () => {
    const p = pointsById.get("alk.charakteristika")!;
    expect(p.prereqs).toContain("uv.deleni-zivin");
    expect(text({ pointId: p.id, place: "intro" })).toContain(`<point title="${pointsById.get("uv.deleni-zivin")!.title}"`);
  });

  it("describes what she just did", () => {
    expect(situation(point, { pointId: P, place: "intro" })).toMatch(/for the first time/);
    expect(situation(point, { pointId: P, place: "topic" })).toMatch(/topic overview/);
    const wrongChoice = situation(point, { pointId: P, place: "exercise", exerciseId: "jak", answer: { type: "choice", selected: [wrong], guessed: true } });
    expect(wrongChoice).toContain(`She chose „${choice.options[wrong].text}“`);
    expect(wrongChoice).toContain(`The right answer: „${choice.options[right].text}“`);
    expect(wrongChoice).toMatch(/was wrong\. She marked her answer as a guess\./);
    expect(situation(point, { pointId: P, place: "exercise", exerciseId: "jak", answer: { type: "choice", selected: [right], guessed: false } })).toMatch(/was right\./);
    expect(situation(point, { pointId: P, place: "exercise", exerciseId: "stopy", answer: { type: "reveal", selfGrade: "hard" } })).toMatch(/with effort/);
    expect(situation(point, { pointId: P, place: "exercise", exerciseId: "stopy" })).toMatch(/not rated herself yet/);
    expect(situation(point, { pointId: P, place: "exercise", exerciseId: "vyklad", answer: { type: "dontKnow" } })).toMatch(/Nevím/);
    const explained = situation(point, { pointId: P, place: "exercise", exerciseId: "vyklad", answer: { type: "explain", covered: [0], text: "moje odpověď" } });
    expect(explained).toMatch(/ticked as covered: „[^“]+“; not covered: „/);
    expect(explained).toContain("Her written answer: „moje odpověď“");
    // Calculations are not asked any more: nothing about them.
    expect(situation(pointsById.get("sach.gn")!, { pointId: "sach.gn", place: "exercise", exerciseId: "vypocet" })).toBe("She has just practised this point.");
  });

  it("passes on what she wrote from memory, and how to correct her answer", () => {
    const recalled = situation(point, { pointId: P, place: "exercise", exerciseId: "jak", answer: { type: "choice", selected: [wrong], guessed: false, recall: "jen lepek" } });
    expect(recalled).toContain("Before the options appeared, she answered from memory in her own words: „jen lepek“. She chose");
    const wrote = situation(point, { pointId: P, place: "exercise", exerciseId: "stopy", answer: { type: "reveal", text: "nevím přesně" } });
    expect(wrote).toContain("in her own words: „nevím přesně“. Then she revealed the answer; she hasn't rated herself yet.");
    expect(situation(point, { pointId: P, place: "exercise", exerciseId: "stopy", answer: { type: "reveal", text: "x", selfGrade: "good" } })).toMatch(/rated herself: she knew it\.$/);
    expect(STATIC_BLOCK).toContain(`When her message is exactly "${CORRECTION_REQUEST}"`);
  });

  it("marks the question she has just answered, and only that one", () => {
    const t = text({ pointId: P, place: "exercise", exerciseId: "stopy", answer: { type: "reveal", selfGrade: "good" } });
    expect(t.match(/current="/g)).toHaveLength(1);
    expect(t).toMatch(/<question type="recall" current=/);
    expect(text({ pointId: P, place: "intro" })).not.toContain('current="');
  });
});

describe("tutor context check", () => {
  it("refuses an unknown point and drops what doesn't fit", () => {
    expect(checkContext({ pointId: "no.such", place: "intro" })).toBeNull();
    // An exercise or answer outside the exercise place is dropped.
    expect(checkContext({ pointId: P, place: "intro", exerciseId: "jak", answer: { type: "dontKnow" } })).toEqual({ pointId: P, place: "intro" });
    // An exercise of another point.
    expect(checkContext({ pointId: P, place: "exercise", exerciseId: "nope", answer: { type: "dontKnow" } })).toEqual({ pointId: P, place: "exercise" });
    // An answer of another type, or an option that isn't there.
    expect(checkContext({ pointId: P, place: "exercise", exerciseId: "jak", answer: { type: "reveal", selfGrade: "good" } })).toEqual({ pointId: P, place: "exercise", exerciseId: "jak" });
    expect(checkContext({ pointId: P, place: "exercise", exerciseId: "jak", answer: { type: "choice", selected: [9], guessed: false } })).toEqual({ pointId: P, place: "exercise", exerciseId: "jak" });
    const ok: TutorContext = { pointId: P, place: "exercise", exerciseId: "jak", answer: { type: "choice", selected: [right], guessed: false } };
    expect(checkContext(ok)).toEqual(ok);
    expect(checkContext({ pointId: P, place: "exercise", exerciseId: "vyklad", answer: { type: "dontKnow" } })?.answer).toEqual({ type: "dontKnow" });
  });

  it("takes her recorded answer as the study event has it", () => {
    expect(tutorAnswer({ type: "choice", selected: [1], guessed: false })).toEqual({ type: "choice", selected: [1], guessed: false });
    expect(tutorAnswer({ type: "choice", selected: [1], guessed: false, recall: " v žaludku " })).toEqual({ type: "choice", selected: [1], guessed: false, recall: "v žaludku" });
    expect(tutorAnswer({ type: "reveal", selfGrade: "hard", text: "slinivka" })).toEqual({ type: "reveal", selfGrade: "hard", text: "slinivka" });
    expect(tutorAnswer({ type: "explain", covered: [0, 2], text: "  " })).toEqual({ type: "explain", covered: [0, 2] });
    expect(tutorAnswer({ type: "numeric", value: "12", seed: 1 })).toBeUndefined();
    expect(tutorAnswer(null)).toBeUndefined();
  });
});

describe("the correction after an answer", () => {
  it("comes when she didn't know, didn't get it right, guessed, or wrote her own words", () => {
    expect(wantsCorrection({ type: "dontKnow" })).toBe(true);
    expect(wantsCorrection({ type: "choice", selected: [0], guessed: false }, "wrong")).toBe(true);
    expect(wantsCorrection({ type: "choice", selected: [0], guessed: true }, "correct")).toBe(true);
    expect(wantsCorrection({ type: "choice", selected: [0], guessed: false, recall: "pepsin" }, "correct")).toBe(true);
    expect(wantsCorrection({ type: "reveal", text: "pepsin" })).toBe(true);
    expect(wantsCorrection({ type: "explain", covered: [0] }, "partial")).toBe(true);
    expect(wantsCorrection({ type: "explain", covered: [0, 1], text: "takhle" }, "correct")).toBe(true);
  });

  it("doesn't come for a right answer with nothing written", () => {
    expect(wantsCorrection({ type: "choice", selected: [0], guessed: false }, "correct")).toBe(false);
    expect(wantsCorrection({ type: "reveal" })).toBe(false);
    expect(wantsCorrection({ type: "explain", covered: [0, 1] }, "correct")).toBe(false);
    expect(wantsCorrection(undefined)).toBe(false);
  });
});
