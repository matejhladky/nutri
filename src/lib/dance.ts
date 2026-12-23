/**
 * The narwhal's dance to her song (src/components/today/Narwhal.tsx): a pure function of where the song is (s), so it
 * keeps to the beat however she pauses, seeks or comes back to Dnes. A choreography (src/lib/dance-cesta.ts) has three
 * tracks, all counted in beats from the song's first bar:
 *  - parts: the song's sections, each danced in a style (a nod for a verse, hops and spins for a chorus, …);
 *  - cues: moves for moments in the lyrics (a spin, a flop on its back, dizzy eyes, a held breath, hearts, …);
 *  - path: where it swims in its box (−1 left … 1 right); it faces the way it swims, and turns round where it doubles
 *    back.
 * Every style is at rest on every beat and every cue at its start and end, so the moves join up whatever comes next.
 * Particles (notes, hearts, sparkles, bubbles, z's) rise from where the blowhole was when they were sent up.
 */

export type DanceFace = "open" | "closed" | "happy" | "dizzy" | "dead" | "peek";
export type Tail = "slow" | "beat" | "fast";

export type Style = "float" | "nod" | "bob" | "hop" | "chorus" | "headbang" | "triplet" | "wobble" | "sway" | "quiz" | "still";
export type Move =
  | "spin"
  | "flop"
  | "dizzy"
  | "puff"
  | "proud"
  | "tilt"
  | "curl"
  | "wink"
  | "sleep"
  | "greet"
  | "hearts"
  | "sparkle"
  | "bubble"
  | "jump"
  | "look";

export type Choreography = {
  /** One beat (s), and when the first bar starts (s). */
  beat: number;
  first: number;
  /** From a beat on, the style (in order; the first at 0). */
  parts: { at: number; style: Style }[];
  /** A move from a beat (whole beats) for so many beats (in order, not overlapping). */
  cues: { at: number; move: Move; beats: number }[];
  /** Where it is at a beat, −1 … 1 (in order; between two, it swims; `dir`: which way it faces when it stays put). */
  path: { at: number; x: number; dir?: 1 | -1 }[];
};

/**
 * Its pose: `x` in its box (−1 … 1), `facing` (1 right, −1 left, in between mid-turn), `y` in px (negative = up),
 * `rotate` in degrees (positive = head down), its width and height (`sx`, `sy`; −1 = on its back), its face, and how
 * fast its tail goes.
 */
export type Pose = { x: number; facing: number; y: number; rotate: number; sx: number; sy: number; face: DanceFace; tail: Tail };

export type ParticleKind = "note" | "notes" | "heart" | "sparkle" | "bubble" | "zed";
/**
 * A particle: sent up at box position `from` (−1 … 1) on the side the blowhole was on (`side`), now `dx`/`dy` px from
 * there, with its opacity and size.
 */
export type Particle = { id: string; kind: ParticleKind; from: number; side: 1 | -1; dx: number; dy: number; opacity: number; scale: number };

type Body = { y: number; rotate: number; sx: number; sy: number; face: DanceFace };

const mod = (a: number, n: number) => ((a % n) + n) % n;
const frac = (a: number) => a - Math.floor(a);
const ease = (q: number) => (q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2);
const smooth = (q: number) => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
/** A beat's accent: 0 on the beat, 1 a tenth of a beat later, back to 0 by the next beat. */
const hit = (p: number) => (p < 0.1 ? p / 0.1 : ((1 - p) / 0.9) ** 2);
/** A hop of `h` px over `q` 0 → 1. */
const hop = (q: number, h: number) => -h * 4 * q * (1 - q);
/** 0 → 1 over the first `r` beats of a move of `len` beats, and back to 0 over its last. */
const hold = (b: number, len: number, r = 0.3) => Math.min(smooth(b / r), smooth((len - b) / r));
const body = (face: DanceFace, b: Partial<Body> = {}): Body => ({ y: 0, rotate: 0, sx: 1, sy: 1, face, ...b });

/** How each style moves (`b`: beats into the part), how fast its tail goes and how often a note rises (0: none). */
const STYLES: Record<Style, { tail: Tail; notes: number; move: (b: number) => Body }> = {
  // eyes closed, swaying with the music
  float: { tail: "slow", notes: 4, move: (b) => body("closed", { y: -0.75 * (1 - Math.cos(2 * Math.PI * b)), rotate: 4 * Math.sin(Math.PI * b) }) },
  // a nod on every beat
  nod: { tail: "beat", notes: 2, move: (b) => body("open", { y: 1.2 * hit(frac(b)), rotate: 9 * hit(frac(b)) }) },
  // bouncing twice a beat
  bob: { tail: "fast", notes: 1, move: (b) => body("happy", { y: -3 * Math.sin(Math.PI * frac(2 * b)), rotate: 3 * Math.sin(2 * Math.PI * b) }) },
  // a hop on every beat, leaning one way, then the other
  hop: {
    tail: "beat",
    notes: 1,
    move: (b) => body("happy", { y: hop(frac(b), 7), rotate: 5 * Math.sin(Math.PI * frac(b)) * (mod(Math.floor(b), 2) ? -1 : 1), sy: 1 - 0.1 * hit(frac(b)) }),
  },
  // a round of four bars: hops; two nods and a spin; a shimmy; three hops and a big one
  chorus: {
    tail: "beat",
    notes: 1,
    move: (b) => {
      const p = frac(b);
      const k = mod(Math.floor(b), 4);
      switch (mod(Math.floor(b / 4), 4)) {
        case 0:
          return body("happy", { y: hop(p, 7), rotate: 5 * Math.sin(Math.PI * p) * (k % 2 ? -1 : 1), sy: 1 - 0.1 * hit(p) });
        case 1: {
          if (k < 2) return body("happy", { rotate: 10 * hit(p) });
          const q = (k - 2 + p) / 2;
          return body("happy", { y: hop(q, 6), rotate: 360 * ease(q) });
        }
        case 2:
          return body("happy", { y: -2 * hit(p), rotate: 7 * Math.sin(4 * Math.PI * (k + p)) });
        default:
          return body("happy", { y: hop(p, k === 3 ? 11 : 6), sy: 1 - 0.08 * hit(p) });
      }
    },
  },
  // nodding hard, twice a beat
  headbang: { tail: "fast", notes: 1, move: (b) => body("happy", { y: 1.5 * hit(frac(2 * b)), rotate: 12 * hit(frac(2 * b)) }) },
  // three nods a beat, eyes shut tight (the rapid triplets)
  triplet: { tail: "fast", notes: 1, move: (b) => body("closed", { y: hit(frac(3 * b)), rotate: 9 * hit(frac(3 * b)) }) },
  // woozy, as if under water (filtered drums, warped strings)
  wobble: {
    tail: "slow",
    notes: 4,
    move: (b) => body("closed", { y: -1 + Math.cos(2 * Math.PI * b), rotate: 8 * Math.sin(Math.PI * b), sy: 1 + 0.05 * Math.sin(Math.PI * b) ** 2 }),
  },
  // swaying with a little lift on the beat
  sway: { tail: "beat", notes: 2, move: (b) => body("happy", { y: hop(frac(b), 2.5), rotate: 6 * Math.sin(Math.PI * b) }) },
  // question and answer: a tilt of the head, then a hop
  quiz: {
    tail: "beat",
    notes: 2,
    move: (b) =>
      mod(Math.floor(b), 2) ? body("happy", { y: hop(frac(b), 6) }) : body("open", { rotate: -11 * Math.sin(Math.PI * frac(b)) }),
  },
  // listening
  still: { tail: "slow", notes: 0, move: (b) => body("open", { y: -0.5 * (1 - Math.cos(2 * Math.PI * b)) }) },
};

/** Each move (`b`: beats into it, `len` its length). */
const MOVES: Record<Move, (b: number, len: number) => Body> = {
  spin: (b, len) => body("happy", { y: hop(b / len, 6), rotate: 360 * ease(b / len) }),
  // onto its back, and up again at the end; peeks once if it lies there long
  flop: (b, len) => {
    const sy = b < 0.3 ? Math.cos((Math.PI * b) / 0.3) : b > len - 0.3 ? Math.cos((Math.PI * (len - b)) / 0.3) : -1;
    return body(len >= 3 && Math.floor(b) === Math.floor(len / 2) ? "peek" : "dead", { sy });
  },
  dizzy: (b, len) => body("dizzy", { rotate: 10 * Math.sin(4 * Math.PI * b) * hold(b, len), y: -1.5 * hold(b, len) }),
  // holding its breath, puffed up
  puff: (b, len) => body("closed", { sx: 1 + 0.12 * hold(b, len), sy: 1 + 0.12 * hold(b, len) }),
  proud: (b, len) => body("happy", { sy: 1 + 0.08 * hold(b, len), rotate: -8 * hold(b, len), y: -2 * hold(b, len) }),
  tilt: (b, len) => body("open", { rotate: -12 * hold(b, len) }),
  // snuggled up
  curl: (b, len) => body("closed", { sx: 1 - 0.06 * hold(b, len), sy: 1 - 0.15 * hold(b, len), rotate: 6 * hold(b, len) }),
  wink: (b, len) => body("peek", { rotate: -5 * hold(b, len) }),
  sleep: (b, len) => body("closed", { rotate: -9 * hold(b, len), y: 1.5 * hold(b, len) }),
  greet: (b, len) => body("happy", { y: hop(b / len, 9) }),
  hearts: (b, len) => body("happy", { rotate: 5 * Math.sin(Math.PI * b) * hold(b, len), y: hop(frac(b), 3) }),
  sparkle: (b, len) => body("happy", { sy: 1 + 0.06 * hold(b, len), rotate: -6 * hold(b, len), y: -3 * hold(b, len) }),
  bubble: (b, len) => body("open", { rotate: -4 * hold(b, len) }),
  jump: (b, len) => body("happy", { y: hop(b / len, 14), rotate: -10 * Math.sin((Math.PI * b) / len), sy: 1 + 0.06 * Math.sin((Math.PI * b) / len) }),
  look: () => body("open"),
};

/** What each move sends up: a kind on beats into it (`every` beats; 0 = once, at the start). */
const MOVE_PARTICLES: Partial<Record<Move, { kind: ParticleKind; every: number }>> = {
  greet: { kind: "heart", every: 0 },
  hearts: { kind: "heart", every: 1 },
  sparkle: { kind: "sparkle", every: 0.5 },
  jump: { kind: "sparkle", every: 0.5 },
  bubble: { kind: "bubble", every: 0 },
  sleep: { kind: "zed", every: 1 },
};
/** How many beats a particle lives. */
const LIFE: Record<ParticleKind, number> = { note: 2.2, notes: 2.2, heart: 2.6, sparkle: 1, bubble: 2.4, zed: 2.2 };

/** Beats from the first bar. */
export const beatsAt = (c: Choreography, t: number) => (t - c.first) / c.beat;

const partAt = (c: Choreography, b: number) => {
  let part = c.parts[0];
  for (const p of c.parts) if (p.at <= b) part = p;
  return part;
};
const cueAt = (c: Choreography, b: number) => c.cues.find((q) => q.at <= b && b < q.at + q.beats) ?? null;

/** Where it is (−1 … 1), which way it faces, and how fast it swims (box widths per beat). */
function along(c: Choreography, b: number) {
  const path = c.path;
  let dir: 1 | -1 = path[0].dir ?? 1;
  for (let i = 0; i < path.length; i++) {
    const a = path[i];
    const z = path[i + 1];
    const moving = z && z.x !== a.x;
    const next: 1 | -1 = moving ? (z.x > a.x ? 1 : -1) : (a.dir ?? dir);
    if (!z || b < z.at) {
      if (b < a.at) return { x: a.x, facing: dir, speed: 0 };
      const len = z ? z.at - a.at : Infinity;
      const q = z ? (b - a.at) / len : 0;
      // turning round at the start of the stretch, over a third of a beat
      const t = Math.min(1, (b - a.at) / Math.min(0.35, len));
      const facing = next === dir ? dir : dir * Math.cos(Math.PI * t);
      return { x: z ? a.x + (z.x - a.x) * ease(q) : a.x, facing, speed: moving ? Math.abs(z.x - a.x) / len : 0 };
    }
    dir = next;
  }
  return { x: path[path.length - 1].x, facing: dir, speed: 0 };
}

export function dancePose(c: Choreography, t: number): Pose {
  const b = beatsAt(c, t);
  const part = partAt(c, b);
  const style = STYLES[part.style];
  const cue = cueAt(c, b);
  const move = cue ? MOVES[cue.move](b - cue.at, cue.beats) : style.move(Math.max(0, b - part.at));
  const where = along(c, b);
  return {
    x: where.x,
    facing: where.facing,
    ...move,
    tail: where.speed > 0.2 ? "fast" : style.tail,
  };
}

/** The particles in the air at `t`: notes on the beat by the style, and what the cues send up. */
export function danceParticles(c: Choreography, t: number): Particle[] {
  const b = beatsAt(c, t);
  const out: Particle[] = [];
  const send = (id: string, kind: ParticleKind, at: number, n: number) => {
    const age = (b - at) / LIFE[kind];
    if (age < 0 || age >= 1) return;
    const where = along(c, at);
    const side = where.facing < 0 ? -1 : 1;
    const wobble = (n % 2 ? 1 : -1) * Math.sin(Math.PI * age);
    const fade = age < 0.15 ? age / 0.15 : age > 0.6 ? (1 - age) / 0.4 : 1;
    const base = { id, kind, from: where.x, side } as const;
    if (kind === "sparkle") {
      const angle = n * 2.4;
      out.push({ ...base, dx: 26 * Math.cos(angle), dy: -8 + 18 * Math.sin(angle), opacity: Math.sin(Math.PI * age), scale: 0.4 + 0.8 * Math.sin(Math.PI * age) });
    } else if (kind === "bubble") {
      out.push({ ...base, dx: 3 * wobble, dy: -30 * age, opacity: fade, scale: 0.6 + 0.6 * age });
    } else if (kind === "zed") {
      out.push({ ...base, dx: 10 * age, dy: -20 * age, opacity: fade, scale: 0.6 + 0.6 * age });
    } else {
      const rise = kind === "heart" ? 30 : 26;
      out.push({ ...base, dx: 7 * wobble, dy: -rise * (1 - (1 - age) ** 2), opacity: fade, scale: 0.7 + 0.3 * Math.min(1, age / 0.3) });
    }
  };
  // notes: on the beats the style keeps
  for (let e = Math.max(0, Math.floor(b) - 3); e <= Math.floor(b); e++) {
    const style = STYLES[partAt(c, e).style];
    if (!style.notes || mod(e - partAt(c, e).at, style.notes) !== 0 || cueAt(c, e)) continue;
    send(`n${e}`, mod(e, 3) === 0 ? "notes" : "note", e, e);
  }
  // what the cues send up
  for (const cue of c.cues) {
    const what = MOVE_PARTICLES[cue.move];
    if (!what || cue.at > b || cue.at + cue.beats + 3 < b) continue;
    const times = what.every ? Math.ceil(cue.beats / what.every) : 1;
    for (let i = 0; i < times; i++) send(`${cue.at}-${i}`, what.kind, cue.at + i * what.every, i);
  }
  return out;
}
