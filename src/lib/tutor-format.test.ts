import { describe, expect, it } from "vitest";
import { parseReply, spans } from "./tutor-format";

const plain = (text: string) => ({ text, bold: false });

describe("tutor reply format", () => {
  it("splits paragraphs and keeps a list that follows a line of text as a list", () => {
    expect(parseReply("Takhle:\n- **první** bod\n- druhý\n  pokračuje\n\nKonec.")).toEqual([
      { list: false, lines: [[plain("Takhle:")]] },
      { list: true, ordered: false, items: [[{ text: "první", bold: true }, plain(" bod")], [plain("druhý"), plain(" pokračuje")]] },
      { list: false, lines: [[plain("Konec.")]] },
    ]);
    expect(parseReply("1. a\n2) b")).toEqual([{ list: true, ordered: true, items: [[plain("a")], [plain("b")]] }]);
  });

  it("shows nothing but text: no headings, no half-arrived bold markers, no HTML", () => {
    expect(parseReply("## Nadpis")).toEqual([{ list: false, lines: [[plain("Nadpis")]] }]);
    expect(spans("Tady je **hlavní")).toEqual([plain("Tady je hlavní")]);
    expect(spans("<b>x</b> **y**")).toEqual([plain("<b>x</b> "), { text: "y", bold: true }]);
  });
});
