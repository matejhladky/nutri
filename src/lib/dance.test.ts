import { describe, expect, it } from "vitest";
import { beatsAt, dancePose, danceParticles, type Choreography } from "./dance";
import { songFor } from "./song";

const dance = songFor("l1")!.dance!;
const SONG = 282;
/** The time (s) of beat `b`. */
const at = (b: number) => dance.first + b * dance.beat;

describe("the narwhal's dance to Lucka's song", () => {
  it("is laid out in order: parts over the whole song, cues on whole beats one after another, a path inside its box", () => {
    expect(dance.parts[0].at).toBe(0);
    for (let i = 1; i < dance.parts.length; i++) expect(dance.parts[i].at, `part ${i}`).toBeGreaterThan(dance.parts[i - 1].at);
    expect(at(dance.parts.at(-1)!.at)).toBeGreaterThan(SONG - 10);
    for (const [i, cue] of dance.cues.entries()) {
      expect(Number.isInteger(cue.at) && Number.isInteger(cue.beats) && cue.beats > 0, `cue ${i} (${cue.move})`).toBe(true);
      if (i) expect(cue.at, `cue ${i} (${cue.move}) after the one before`).toBeGreaterThanOrEqual(dance.cues[i - 1].at + dance.cues[i - 1].beats);
    }
    for (const [i, point] of dance.path.entries()) {
      expect(Math.abs(point.x), `path ${i}`).toBeLessThanOrEqual(1);
      if (i) expect(point.at, `path ${i}`).toBeGreaterThan(dance.path[i - 1].at);
    }
  });

  it("moves smoothly through the whole song: no jumps from one frame to the next", () => {
    let prev = dancePose(dance, 0);
    for (let t = 1 / 240; t < SONG; t += 1 / 240) {
      const pose = dancePose(dance, t);
      const spin = Math.abs(pose.rotate - prev.rotate) % 360;
      const where = `at ${t.toFixed(3)} s (beat ${beatsAt(dance, t).toFixed(2)})`;
      expect(Math.min(spin, 360 - spin), `rotate ${where}`).toBeLessThan(4);
      expect(Math.abs(pose.y - prev.y), `y ${where}`).toBeLessThan(1);
      expect(Math.abs(pose.x - prev.x), `x ${where}`).toBeLessThan(0.02);
      expect(Math.abs(pose.facing - prev.facing), `facing ${where}`).toBeLessThan(0.1);
      expect(Math.abs(pose.sx - prev.sx) + Math.abs(pose.sy - prev.sy), `size ${where}`).toBeLessThan(0.1);
      prev = pose;
    }
  });

  it("sends up a few things at a time", () => {
    let most = 0;
    for (let t = 0; t < SONG; t += 0.05) most = Math.max(most, danceParticles(dance, t).length);
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(10);
  });
});

describe("dancing", () => {
  // A small choreography: a bar of floating, a bar of nodding with a flop on its back, then hops while it swims right.
  const c: Choreography = {
    beat: 0.5,
    first: 0,
    parts: [
      { at: 0, style: "float" },
      { at: 4, style: "nod" },
      { at: 8, style: "hop" },
      { at: 16, style: "still" },
    ],
    cues: [{ at: 5, move: "flop", beats: 2 }],
    path: [
      { at: 0, x: 0, dir: -1 },
      { at: 8, x: 0 },
      { at: 12, x: 1 },
    ],
  };

  it("dances each part in its style: eyes closed floating, open nodding, smiling hopping", () => {
    expect(dancePose(c, at2(1.5)).face).toBe("closed");
    expect(dancePose(c, at2(4.1)).face).toBe("open");
    expect(dancePose(c, at2(4.1)).rotate).toBeCloseTo(9);
    expect(dancePose(c, at2(8.5)).face).toBe("happy");
    expect(dancePose(c, at2(8.5)).y).toBeCloseTo(-7);
  });

  it("flops onto its back for a cue and gets back up when it ends", () => {
    expect(dancePose(c, at2(4.9)).sy).toBe(1);
    expect(dancePose(c, at2(6)).sy).toBe(-1);
    expect(dancePose(c, at2(6)).face).toBe("dead");
    expect(dancePose(c, at2(7)).sy).toBeCloseTo(1);
  });

  it("faces the way it swims, turning round where it sets off the other way", () => {
    expect(dancePose(c, at2(2)).facing).toBe(-1);
    expect(dancePose(c, at2(8.1)).facing).toBeGreaterThan(-1);
    expect(dancePose(c, at2(8.1)).facing).toBeLessThan(1);
    expect(dancePose(c, at2(10)).facing).toBe(1);
    expect(dancePose(c, at2(10)).x).toBeCloseTo(0.5);
    expect(dancePose(c, at2(14)).x).toBe(1);
  });

  it("sends notes up from where it was, and none while it only listens", () => {
    const notes = danceParticles(c, at2(9.5));
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) expect(n.kind === "note" || n.kind === "notes").toBe(true);
    expect(danceParticles(c, at2(19))).toEqual([]);
  });

  /** The time (s) of beat `b` in the small choreography. */
  function at2(b: number) {
    return c.first + b * c.beat;
  }
});
