/**
 * Transparent priority of a point (docs/architecture.md, planner): orders NEW points (a multiplier on the breadth
 * score) and weighs due reviews when the day's time is short. Built from explicit, inspectable reasons — no hidden
 * weights:
 *   - written test ×3    one of its criteria is tested in the written test — the part that gates the whole exam
 *   - focus        ×1.25 on top: an area the retake concentrates on (FOCUS_CRITERIA)
 *   - safety       ×1.5  wrong knowledge could harm a client / the right action is referral
 *   - case         ×1.5  model client case: trains the practical exam as a whole flow
 *   - foundation   ×(1 + 0.06·d), d = points that (transitively) build on it, capped at 6
 * Until 2026-12-17 safety was ×3 and case ×2.5. For the retake, multiplied by the written-test weight, they put
 * pregnancy, vitamin K, bioimpedance and the cases' BMR chain ahead of everything she asked to focus on — none of her
 * first 17 new points was from the focus areas. At ×1.5, 15 of the first 25 are, and in simulation every safety point
 * and case is still met at 60 min/day.
 * Tier and per-criterion coverage are handled by the planner's breadth score; this only orders WITHIN that.
 * The full ranking is written to reports/priority.md for review.
 */
import type { PointWithTopic } from "@/content/schema";

export type Priority = { factor: number; reasons: string[] };

export const PRIORITY_WEIGHTS = { written: 3, focus: 1.25, safety: 1.5, case: 1.5, perDependant: 0.06, maxDependants: 6 } as const;

/**
 * Where the retake concentrates (2026-12-17). She failed the written test on 5 Dec; by her account most questions were
 * on physiology, the digestive tract and metabolism (2a–2g), and in December her multiple-choice answers were weakest
 * in minerals (1f, 48 % right) and proteins (1d, 52 %). Every other written criterion still counts: the test asks
 * three questions per criterion and needs two of them right in each — so the bonus is mild. Simulated 2026-12-17
 * (28 days, 60 min, a weaker learner, safety/case still ×3/×2.5): with ×1.5 the thinnest written criteria fell to
 * ~0.55 predicted recall, with ×1.25 none below ~0.62 (with ×1 the focus areas themselves were the thinnest); with
 * safety/case at ×1.5 none below ~0.68. The simulation treats every criterion as equally hard; she isn't, which the
 * bonus and FSRS (failed points return sooner) make up for.
 */
export const FOCUS_CRITERIA: ReadonlySet<string> = new Set(["2a", "2b", "2c", "2d", "2e", "2f", "2g", "1f", "1d"]);

const isCase = (p: PointWithTopic) => p.exercises.some((e) => e.type === "case");

/** Number of points that build on each point, directly or transitively. */
export function dependantCounts(points: PointWithTopic[]): Map<string, number> {
  const children = new Map<string, string[]>();
  for (const p of points) for (const r of p.prereqs) children.set(r, [...(children.get(r) ?? []), p.id]);
  const out = new Map<string, number>();
  for (const p of points) {
    const seen = new Set<string>();
    const stack = [...(children.get(p.id) ?? [])];
    while (stack.length) {
      const c = stack.pop()!;
      if (seen.has(c)) continue;
      seen.add(c);
      stack.push(...(children.get(c) ?? []));
    }
    out.set(p.id, seen.size);
  }
  return out;
}

export function computePriorities(points: PointWithTopic[]): Map<string, Priority> {
  const deps = dependantCounts(points);
  const W = PRIORITY_WEIGHTS;
  const out = new Map<string, Priority>();
  for (const p of points) {
    let factor = 1;
    const reasons: string[] = [];
    if (p.written) {
      factor *= W.written;
      reasons.push("písemný test");
    }
    if (p.written && p.criteria.some((c) => FOCUS_CRITERIA.has(c))) {
      factor *= W.focus;
      reasons.push("těžiště opravného termínu");
    }
    if (p.safety) {
      factor *= W.safety;
      reasons.push("bezpečnost");
    }
    if (isCase(p)) {
      factor *= W.case;
      reasons.push("modelový případ");
    }
    const d = Math.min(deps.get(p.id) ?? 0, W.maxDependants);
    if (d > 0) {
      factor *= 1 + W.perDependant * d;
      reasons.push(`základ pro ${deps.get(p.id)} dalších`);
    }
    out.set(p.id, { factor, reasons });
  }
  return out;
}
