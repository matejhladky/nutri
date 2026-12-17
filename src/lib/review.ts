/**
 * Content review (admin): what is new or changed, so the reviewer never has to search for it, and the reviewer's notes
 * as text to paste back to the author.
 *
 * An item is a point's Výklad (exerciseId "") or one exercise she can be asked; its hash covers everything she sees
 * of it. "New / changed" is measured against content/review-baseline.json (the content when the review began,
 * `pnpm content:baseline`); what the reviewer has looked at is stored per hash (src/server/review.ts), so an item
 * returns to the queue whenever it changes again — after the fix for a note, for one.
 * Pure and isomorphic: used by the server, the review screens, the baseline script and tests.
 */
import type { Exercise, PointWithTopic } from "@/content/schema";
import { instantiateCase } from "@/content/formulas";
import { isRetired, nothingToAsk } from "@/engine/calc";

/** One reviewable item; exerciseId "" is the point's Výklad. */
export type ItemRef = { pointId: string; exerciseId: string };
export type ReviewItem = ItemRef & { key: string; topicId: string; hash: string };

export const itemKey = ({ pointId, exerciseId }: ItemRef) => (exerciseId ? `${pointId}/${exerciseId}` : pointId);

/** JSON with sorted keys (undefined left out), so equal content always gives equal text. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** cyrb53: a fast 53-bit string hash (no crypto needed, same result in the browser, the server and scripts). */
function cyrb53(s: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

export const hashOf = (v: unknown) => cyrb53(stable(v)).toString(36);

/** A card seed fixed per item (option order, example numbers): the same on the server and in the browser. */
export const seedFor = (key: string) => cyrb53(key) % 2147483647;

/** What she reads in a point's Výklad. */
export const introOf = (p: PointWithTopic) => ({ title: p.title, explanation: p.explanation, note: p.note ?? null, status: p.status, pages: p.source.pages });

/** Everything she can see, in study order: per topic, per point its Výklad, then the exercises she can be asked. */
export function reviewItems(points: PointWithTopic[], topicOrder: Map<string, number>): ReviewItem[] {
  const out: ReviewItem[] = [];
  const sorted = [...points].sort((a, b) => (topicOrder.get(a.topicId) ?? 0) - (topicOrder.get(b.topicId) ?? 0) || a.order - b.order);
  for (const p of sorted) {
    if (nothingToAsk(p.exercises)) continue; // never shown to her (only a calculation)
    out.push({ pointId: p.id, exerciseId: "", key: p.id, topicId: p.topicId, hash: hashOf(introOf(p)) });
    for (const e of p.exercises) {
      if (!isRetired(e)) out.push({ pointId: p.id, exerciseId: e.id, key: `${p.id}/${e.id}`, topicId: p.topicId, hash: hashOf(e) });
    }
  }
  return out;
}

/** A stored look at an item (src/server/review.ts): marked fine (note null) or a note. */
export type Look = ItemRef & { hash: string; note: string | null; resolvedAt: string | null };

export type ItemStatus = {
  /** Against the baseline. */
  change: "new" | "changed" | "same";
  /** Looked at in this version (marked fine, or a note on it). */
  reviewed: boolean;
  /** Looked at in an earlier version — so it changed since. */
  seenBefore: boolean;
  /** A note on an earlier version: changed after the reviewer's feedback. */
  noteBefore: boolean;
  /** Unresolved notes, any version. */
  openNotes: number;
};

/** `looks`: those of this item. */
export function statusOf(item: ReviewItem, base: string | undefined, mine: Look[]): ItemStatus {
  const before = mine.filter((l) => l.hash !== item.hash);
  return {
    change: base === undefined ? "new" : base === item.hash ? "same" : "changed",
    reviewed: mine.some((l) => l.hash === item.hash),
    seenBefore: before.length > 0,
    noteBefore: before.some((l) => l.note !== null),
    openNotes: mine.filter((l) => l.note !== null && !l.resolvedAt).length,
  };
}

/** To review: new or changed (against the baseline, or since it was last looked at), and not looked at in this version. */
export const toReview = (s: ItemStatus) => !s.reviewed && (s.change !== "same" || s.seenBefore);

export function statusLabel(s: ItemStatus): string | null {
  if (s.noteBefore && !s.reviewed) return "Upraveno po připomínce";
  if (s.seenBefore && !s.reviewed) return "Upraveno";
  if (s.change === "new") return "Nové";
  if (s.change === "changed") return "Upraveno";
  return null;
}

/** Quick labels for a note (they go into the text for the author). */
export const NOTE_TAGS = ["Špatná odpověď", "Víc správných", "Nejasné zadání", "Moc snadné", "Mimo skripta", "Čeština"] as const;

/** The item as it was when the note was written. */
export type Snapshot = { topic: string; point: string } & ({ kind: "intro"; title: string } | { kind: "exercise"; exercise: Exercise });

const TYPE_NAME: Record<Exercise["type"], string> = {
  choice: "výběr",
  reveal: "vybavení",
  numeric: "výpočet",
  explain: "vysvětlení nahlas",
  case: "modelový případ",
};

export type NoteForExport = ItemRef & { note: string; tags: string[]; snapshot: Snapshot; changedSince: boolean; gone: boolean };

const options = (opts: { text: string; correct: boolean }[], indent: string) => opts.map((o) => `${indent}${o.correct ? "✓" : "✗"} ${o.text}`);

function exerciseLines(e: Exercise): string[] {
  switch (e.type) {
    case "choice":
      return [`Otázka: ${e.prompt}${e.multiple ? " (víc odpovědí)" : ""}`, ...options(e.options, "  ")];
    case "reveal":
      return [`Otázka: ${e.prompt}`, `Odpověď: ${e.answer}`];
    case "explain":
      return [`Otázka: ${e.prompt}`, `Hlavní body: ${e.keyPoints.join("; ")}`];
    case "numeric":
      return [`Otázka: ${e.prompt}`];
    case "case": {
      const inst = instantiateCase(e, 1);
      return [
        `Případ: ${inst.prompt}`,
        ...e.steps.flatMap((s, i) => {
          const head = `  ${i + 1}. ${inst.steps[i].prompt}`;
          if (s.type === "choice") return [head, ...options(s.options, "     ")];
          if (s.type === "reveal") return [head, `     Odpověď: ${s.answer}`];
          if (s.type === "explain") return [head, `     Hlavní body: ${s.keyPoints.join("; ")}`];
          return [`${head} (spočítané)`];
        }),
      ];
    }
  }
}

/** The notes as plain text to paste to the author: where each item is, what it looked like, and the note. */
export function exportNotes(notes: NoteForExport[], date: string): string {
  const head = `Připomínky k obsahu Nutri (${notes.length}, ${date})`;
  const blocks = notes.map((n, i) => {
    const s = n.snapshot;
    const what = s.kind === "intro" ? "výklad" : `${n.exerciseId} (${TYPE_NAME[s.exercise.type]})`;
    const lines = [`${i + 1}. ${n.pointId} › ${what} — ${s.topic} › ${s.point}`];
    if (s.kind === "exercise") lines.push(...exerciseLines(s.exercise).map((l) => `   ${l}`));
    const tags = n.tags.length ? ` [${n.tags.join(", ")}]` : "";
    lines.push(`   Připomínka${tags}: ${n.note.trim() || "(bez textu)"}`);
    if (n.gone) lines.push("   (Tahle položka už v obsahu není.)");
    else if (n.changedSince) lines.push("   (Od připomínky už upraveno.)");
    return lines.join("\n");
  });
  return [head, ...blocks].join("\n\n");
}
