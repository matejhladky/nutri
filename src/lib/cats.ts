/**
 * "Kočka dne" — the cats greeting Mari at the top of the admin overview (src/components/admin/CatGreeter.tsx).
 * Files live in public/admin/cats, so only an admin session can load them (the proxy guards /admin/*); the list with
 * sizes and titles is cats.json. To add cats: put WebPs there (≤ 900 px; never cropped — memes keep their captions)
 * and list them in cats.json.
 */
import list from "./cats.json";

export type Cat = { id: string; src: string; width: number; height: number; title?: string };

/** Hidden since 2026-12-17 (the admin is used for content review now); `true` brings the greeter back as it was. */
export const SHOW_GREETER = false;

export const CATS: Cat[] = list;

/** Remembers the cat shown last (set by the greeter), so the next page open shows a different one. */
export const CAT_COOKIE = "nutri_cat";

/** A random cat index, never `avoid` when there is a choice (so no cat shows twice in a row). */
export function pickCat(count: number, avoid: number | null = null, random: () => number = Math.random): number {
  if (count <= 1) return 0;
  if (avoid === null || avoid < 0 || avoid >= count) return Math.floor(random() * count);
  const i = Math.floor(random() * (count - 1));
  return i >= avoid ? i + 1 : i;
}

/** The cat for this page open: random, but not the one in the cookie (the one she saw last). */
export const catForVisit = (lastId: string | undefined) => pickCat(CATS.length, CATS.findIndex((c) => c.id === lastId));
