import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATS, catForVisit, pickCat } from "./cats";

describe("Kočka dne", () => {
  it("never shows the same cat twice in a row, and reaches every other cat", () => {
    for (let avoid = 0; avoid < 7; avoid++) {
      const seen = new Set<number>();
      for (let k = 0; k < 6; k++) seen.add(pickCat(7, avoid, () => (k + 0.5) / 6));
      expect(seen.has(avoid)).toBe(false);
      expect(seen.size).toBe(6);
    }
  });

  it("picks freely without a last cat (or an unknown one), and copes with a single cat", () => {
    expect(pickCat(7, null, () => 0.99)).toBe(6);
    expect(pickCat(7, -1, () => 0)).toBe(0);
    expect(pickCat(1, 0)).toBe(0);
    for (let n = 0; n < 50; n++) expect(catForVisit(CATS[2].id)).not.toBe(2);
  });

  it("lists every cat once, each a real file under /admin/cats (served to the admin session only)", () => {
    expect(CATS.length).toBeGreaterThan(50);
    expect(new Set(CATS.map((c) => c.id)).size).toBe(CATS.length);
    for (const c of CATS) {
      expect(c.src).toMatch(/^\/admin\/cats\/cat-\d+\.webp$/);
      expect(existsSync(`public${c.src}`)).toBe(true);
      expect(c.width).toBeLessThanOrEqual(900);
      expect(c.height).toBeLessThanOrEqual(900);
    }
    // …and no stray files that would never be shown.
    expect(readdirSync("public/admin/cats").length).toBe(CATS.length);
  });
});
