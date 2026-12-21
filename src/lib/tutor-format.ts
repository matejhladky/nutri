/**
 * The tutor's replies as the chat shows them: paragraphs, **bold** and lists — nothing else, and never HTML (the
 * sheet renders the parts as text). Pure, so it can be tested without a browser.
 */
export type Span = { text: string; bold: boolean };
export type ReplyBlock = { list: false; lines: Span[][] } | { list: true; ordered: boolean; items: Span[][] };

const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/;

/** One line's bold parts. While a reply streams, a "**" may still wait for its pair: it is not shown. */
export function spans(line: string): Span[] {
  let t = line;
  if ((t.split("**").length - 1) % 2) {
    const at = t.lastIndexOf("**");
    t = t.slice(0, at) + t.slice(at + 2);
  }
  return t
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part) => (part.length > 4 && part.startsWith("**") && part.endsWith("**") ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }));
}

/** Blank lines separate blocks; inside one, text lines and list items form runs ("Takhle:\n- a\n- b"). */
export function parseReply(text: string): ReplyBlock[] {
  const out: ReplyBlock[] = [];
  for (const block of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    let run: ReplyBlock | null = null;
    for (const line of block.split("\n").filter((l) => l.trim())) {
      if (ITEM.test(line)) {
        const ordered = /^\s*\d/.test(line);
        const item = spans(line.replace(ITEM, ""));
        if (run?.list && run.ordered === ordered) run.items.push(item);
        else out.push((run = { list: true, ordered, items: [item] }));
      } else if (run?.list && /^\s+\S/.test(line)) {
        run.items[run.items.length - 1].push({ text: ` ${line.trim()}`, bold: false }); // an item's continued line
      } else if (run && !run.list) {
        run.lines.push(spans(line.replace(/^#+\s*/, "")));
      } else {
        out.push((run = { list: false, lines: [spans(line.replace(/^#+\s*/, ""))] }));
      }
    }
  }
  return out;
}
