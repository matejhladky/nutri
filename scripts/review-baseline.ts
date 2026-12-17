/**
 * pnpm content:baseline — record the current content as the review baseline (content/review-baseline.json). The
 * admin's Revize then lists everything new or changed against it (src/lib/review.ts). Reads the built bundle
 * (`pnpm content:baseline` builds it first). Re-baseline only to start the review afresh: what the reviewer has looked
 * at is kept per version in the database anyway, so a changed item comes back on its own.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { ContentBundle } from "../src/content/schema";
import { reviewItems } from "../src/lib/review";

const FILE = "content/review-baseline.json";
const b = JSON.parse(readFileSync("src/generated/content.json", "utf8")) as ContentBundle;
const items = reviewItems(b.points, new Map(b.topics.map((t) => [t.id, t.order])));
const out = {
  about: "Content as of the review baseline: item → hash. Written by `pnpm content:baseline`; see src/lib/review.ts.",
  created: new Date().toISOString().slice(0, 10),
  items: Object.fromEntries(items.map((i) => [i.key, i.hash])),
};
writeFileSync(FILE, `${JSON.stringify(out, null, 1)}\n`);
console.log(`Review baseline: ${items.length} items (${items.filter((i) => !i.exerciseId).length} explanations) → ${FILE}`);
