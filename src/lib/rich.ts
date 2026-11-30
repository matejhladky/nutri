/**
 * Light markup for texts written to the learners (notices, her "Jak na to do soboty" page):
 *   blank line   → new paragraph
 *   [[Dnes]]     → an app element (page, button) shown as a chip, so it doesn't blend into the sentence
 *   **tuky**     → bold
 */
export type RichToken = { kind: "text" | "ui" | "bold"; value: string };

export function richParagraphs(s: string): RichToken[][] {
  return s
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) =>
      p
        .split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*)/)
        .filter(Boolean)
        .map((t): RichToken =>
          t.startsWith("[[") && t.endsWith("]]")
            ? { kind: "ui", value: t.slice(2, -2) }
            : t.startsWith("**") && t.endsWith("**")
              ? { kind: "bold", value: t.slice(2, -2) }
              : { kind: "text", value: t },
        ),
    );
}

/** The same text without markup (labels, the admin overview). */
export const plainText = (s: string) => s.replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
