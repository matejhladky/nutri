"use client";
/**
 * A narwhal living in the plan card on Dnes (decoration only). Its mood follows her day (src/lib/narwhal.ts): before
 * she starts it waits and now and then nods towards the button; while she is in the middle of the plan it works along
 * in reading glasses, swimming faster; once the plan is done it rejoices (hearts among its bubbles, tricks of its own);
 * at night it sleeps. On arriving at Dnes it celebrates the finished plan, greets her after a break and cheers on exam
 * day; days in a row put hearts among its bubbles. Now and then, when she opens the app, it lies on its back playing
 * dead, peeks twice to see whether she is watching, then jumps back up and swims on laughing (tapped, it gets up at
 * once). Tapped, it does a trick; tapped five times quickly, it gets dizzy; asleep, it wakes up for a while. While her
 * song plays (src/client/song-player.ts) it dances to it, on the beat and to the words (src/lib/dance.ts), all over its
 * box, notes, hearts and sparkles rising from its blowhole; when the song stops it settles and swims on from where it
 * is, and when the song ends it takes a bow. Swimming
 * (one cycle: blow bubbles, turn, swim across), bobbing, tail, fin and blinking are `narwhal-*` animations in
 * globals.css; tricks and bursts are set here with their lengths; the dance is set frame by frame from the song's time.
 * With reduced motion it rests, does no tricks and doesn't dance.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from "react";
import { playsDead, type NarwhalAmbient, type NarwhalMood, type NarwhalMoment } from "@/lib/narwhal";
import { dancePose, danceParticles, type Choreography, type ParticleKind, type Tail } from "@/lib/dance";
import { playerState, songTime, subscribePlayer } from "@/client/song-player";

const BODY = "M27 31 C35 20 52 14.5 70 14.5 C88 14.5 100 23.5 100 34 C100 44.5 89 51 72 51 C53 51 37 46 27 38 Z";

/** The tusk along +x, from its root (hidden in the head) to the tip; rotated into place behind the head. */
const TUSK = "M0 -2.9 L27.5 0 L0 2.9 Z";
/** Its spiral grooves (x along the tusk), closer together towards the tip. */
const GROOVES = [7, 10.8, 14.2, 17.2, 19.9];

const INK = "#1e2420";
const CREAM = "#f3f1ea";
const PINK = "#f3b3bb";
const TONGUE = "#e5828f";
const GOLD = "#f3d79a";
const HEART = "M5 8.6C1.6 6.3 0 4.7 0 2.7 0 1.1 1.2 0 2.6 0c1 0 1.9.6 2.4 1.5C5.5.6 6.4 0 7.4 0 8.8 0 10 1.1 10 2.7c0 2-1.6 3.6-5 5.9Z";
const SPARKLE = "M5 0C5.5 3.3 6.7 4.5 10 5 6.7 5.5 5.5 6.7 5 10 4.5 6.7 3.3 5.5 0 5 3.3 4.5 4.5 3.3 5 0Z";
const ZED = "M1.3 1.3h5.4L1.3 6.7h5.4";
/** Notes rising while it dances: one, and a pair. */
const NOTE = "M5.2 1.2 9.6 0v3L6.8 3.8v6.6a2.6 2 -20 1 1-1.6-1.9Z";
const NOTES = "M3.6 2.3 11 .6v2.5L5 4.5v6.2a2.5 1.9 -20 1 1-1.4-1.8ZM11 3v6.4a2.5 1.9 -20 1 1-1.4-1.8V3.2Z";
/** Dizzy eye: a spiral of half circles round the eye (85, 29). */
const SPIRAL = "M85 29a.6.6 0 0 1 1.2 0 1.2 1.2 0 0 1-2.4 0 1.8 1.8 0 0 1 3.6 0 2.4 2.4 0 0 1-4.8 0";

/** Bubbles from the blowhole (72, 16 in the drawing) at each end of a swim: size in px, x in % of the box, delay in s. */
const BUBBLES = [
  { size: 8, x: 58, delay: 0 },
  { size: 11, x: 61, delay: 0.45 },
  { size: 6, x: 59.5, delay: 0.9 },
];
/** Which bubbles turn into hearts first. */
const HEARTS_FIRST = [1, 0, 2];
/** A celebration's hearts (sideways drift in px, delay in s) and sparkles round the narwhal (% of its box). */
const PARTY_HEARTS = [
  { dx: -9, delay: 0 },
  { dx: 3, delay: 0.15 },
  { dx: 12, delay: 0.3 },
];
const SPARKLES = [
  { x: 10, y: 6, size: 9, delay: 0.15 },
  { x: 33, y: -14, size: 7, delay: 0.27 },
  { x: 55, y: -24, size: 10, delay: 0.2 },
  { x: 81, y: -12, size: 8, delay: 0.35 },
  { x: 100, y: 10, size: 9, delay: 0.25 },
  { x: 2, y: 62, size: 7, delay: 0.4 },
];
const ZEDS = [
  { size: 6, delay: 0 },
  { size: 7.5, delay: 1.1 },
  { size: 9, delay: 2.2 },
];

type Face = "open" | "closed" | "happy" | "dizzy" | "dead" | "peek";
type Trick = "hop" | "roll" | "loop" | "wiggle" | "spin" | "nod" | "wake" | "dizzy" | "getUp" | "bow" | NarwhalMoment;

/**
 * Each trick: its keyframes (globals.css), length, the face it makes (or `faces`: from which ms on, which face), what
 * it sends up, and for how many ms it stops swimming (`hold`: tail, fin and bobbing stop too).
 */
const TRICKS: Record<
  Trick,
  { keyframes: string; ms: number; face?: Face; faces?: [number, Face][]; burst?: "heart" | "party"; hold?: number }
> = {
  hop: { keyframes: "narwhal-hop", ms: 900, face: "happy" },
  roll: { keyframes: "narwhal-roll", ms: 1000 },
  loop: { keyframes: "narwhal-loop", ms: 1200, face: "happy" },
  wiggle: { keyframes: "narwhal-wiggle", ms: 1100, face: "happy", burst: "heart" },
  spin: { keyframes: "narwhal-spin", ms: 900 },
  // From playing dead: a jump that turns it right side up (laughing from when it is edge-on), swimming on from the
  // landing, and a giggle.
  getUp: { keyframes: "narwhal-get-up", ms: 2600, face: "dead", faces: [[400, "happy"]], hold: 800 },
  nod: { keyframes: "narwhal-nod", ms: 1300 },
  // At the end of her song: a bow, and a heart.
  bow: { keyframes: "narwhal-nod", ms: 1300, face: "happy", burst: "heart" },
  wake: { keyframes: "narwhal-wake", ms: 800, face: "open" },
  dizzy: { keyframes: "narwhal-dizzy", ms: 2200, face: "dizzy" },
  greet: { keyframes: "narwhal-hop", ms: 1300, face: "happy", burst: "heart" },
  celebrate: { keyframes: "narwhal-hop-high", ms: 1700, face: "happy", burst: "party" },
  cheer: { keyframes: "narwhal-hop-high", ms: 1700, face: "happy", burst: "party" },
};

/**
 * How it carries on in each mood: one swim cycle in s (0: it stays in the middle), tail, fin and bob in s, and the
 * tricks it does on its own every lo–hi s.
 */
const AMBIENT: Record<NarwhalAmbient, { cycle: number; tail: number; fin: number; bob: number; tricks: Trick[]; every: [number, number] }> = {
  waiting: { cycle: 22, tail: 0.7, fin: 1.4, bob: 1.8, tricks: ["nod"], every: [14, 22] },
  busy: { cycle: 15, tail: 0.45, fin: 0.9, bob: 1.4, tricks: ["hop"], every: [18, 28] },
  happy: { cycle: 19, tail: 0.55, fin: 1.1, bob: 1.6, tricks: ["roll", "loop", "wiggle", "spin", "hop"], every: [8, 14] },
  sleepy: { cycle: 0, tail: 1.8, fin: 2.6, bob: 3.2, tricks: [], every: [0, 0] },
};
const TAP_TRICKS: Trick[] = ["hop", "roll", "loop", "wiggle", "spin"];
const DIZZY_TAPS = 5;
const DIZZY_WITHIN_MS = 1800;
const AWAKE_MS = 6000;

/**
 * Playing dead: on its back (the swim, tail, fin and bobbing stopped), it peeks this often and this long, the first time
 * after `FIRST_PEEK` ms, then every `BETWEEN_PEEKS` ms; `GETS_UP` ms after the last peek it jumps up (each lo–hi).
 */
const LYING = "rotateX(180deg)";
const PEEKS = 2;
const PEEK_MS = 700;
const FIRST_PEEK = [2400, 4000];
const BETWEEN_PEEKS = [2200, 3600];
const GETS_UP = [1200, 2400];
const between = ([lo, hi]: number[]) => lo + Math.random() * (hi - lo);
/** Opening the app, it lies this far into a swim cycle: on its way across, not at the wall. */
const LIES_AT = 0.3;
/** Back in the app after this long elsewhere counts as opening it again. */
const AWAY_MS = 10 * 60_000;

/**
 * Dancing: it swims to its place in the dance in `APPROACH` ms (a base + per px of the way), then eases into the dance
 * over `EASE_IN` ms. When the song stops it settles over `SETTLE` ms (asleep, back to the middle) and swims on from
 * where it is. Its tail and fin keep the dance's pace (s); it keeps `EDGE` px from the sides of its box.
 */
const APPROACH = { base: 500, perPx: 4, max: 1500 };
const EASE_IN = 300;
const SETTLE = 450;
const EDGE = 4;
const DANCE_TAIL: Record<Tail, number> = { slow: 1, beat: 0.39, fast: 0.25 };
const DANCE_FIN: Record<Tail, number> = { slow: 1.6, beat: 0.77, fast: 0.5 };
const easeInOut = (q: number) => (q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Degrees to −180 … 180, so settling from a spin doesn't spin it back. */
const near = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** CSS `ease-in-out` (cubic-bezier(0.42, 0, 0.58, 1)) turned round: the part of a stretch's time at which it is `s` of the way. */
function easeInOutTime(s: number) {
  const x = (m: number) => 3 * (1 - m) ** 2 * m * 0.42 + 3 * (1 - m) * m * m * 0.58 + m ** 3;
  const y = (m: number) => 3 * (1 - m) * m * m + m ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (y(m) < s) lo = m;
    else hi = m;
  }
  return x((lo + hi) / 2);
}
/** Where in a swim cycle (globals.css: across 16–50 %, back 66–100 %) it is `s` of the way across, facing right or left. */
const swimPhase = (s: number, facing: number) =>
  facing > 0 ? 0.16 + 0.34 * easeInOutTime(clamp01(s)) : 0.66 + 0.34 * easeInOutTime(1 - clamp01(s));

/** What rises while it dances (drawn in 12 × 12). */
const PARTICLES: Record<ParticleKind, { d: string; fill: string; stroke?: string }> = {
  note: { d: NOTE, fill: CREAM },
  notes: { d: NOTES, fill: CREAM },
  heart: { d: HEART, fill: PINK },
  sparkle: { d: SPARKLE, fill: GOLD },
  bubble: { d: "M6 1.2a4.8 4.8 0 1 1 0 9.6a4.8 4.8 0 1 1 0-9.6Z", fill: "rgba(243,241,234,0.15)", stroke: "rgba(243,241,234,0.75)" },
  zed: { d: ZED, fill: "none", stroke: CREAM },
};
const PARTICLE_POOL = 10;

/** Where it is, which way it faces and how it holds itself, as last shown. */
type Shown = { x: number; facing: number; y: number; rotate: number; sx: number; sy: number };

/** A dance in progress (refs only: the frame loop runs outside React). */
type Session = {
  dance: Choreography;
  /** Where it set off from (px), when, for how long, and which way. */
  fromX: number;
  startedAt: number;
  approachMs: number;
  travel: 1 | -1;
  arrivedAt: number | null;
  last: Shown;
  /** The song stopped (`bow`: it ended): it settles from what it showed then. */
  stopping: { at: number; bow: boolean; from: Shown } | null;
};

const pick = (from: Trick[], not: Trick | null) => {
  const options = from.length > 1 ? from.filter((t) => t !== not) : from;
  return options[Math.floor(Math.random() * options.length)];
};

/** Once per app load: the roll for playing dead, and whether a narwhal has already shown up since. */
let openingRoll: number | undefined;
let opened = false;
const markOpened = () => {
  opened = true;
};

const STILL = "(prefers-reduced-motion: reduce)";
const onMotionChange = (cb: () => void) => {
  const m = matchMedia(STILL);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const prefersStill = () => matchMedia(STILL).matches;

export function Narwhal({ mood, className = "" }: { mood: NarwhalMood; className?: string }) {
  const still = useSyncExternalStore(onMotionChange, prefersStill, () => true);
  const ambient = AMBIENT[mood.ambient];
  const sleepy = mood.ambient === "sleepy";
  // The first narwhal since the app opened may be lying on its back from the start.
  const [opening] = useState(() => !still && !opened && !playerState().playing && playsDead(mood, (openingRoll ??= Math.random())));
  const [trick, setTrick] = useState<{ name: Trick | "playDead"; n: number; face?: Face; hold?: boolean } | null>(() =>
    opening ? { name: "playDead", n: 1, face: "dead", hold: true } : null,
  );
  const [awake, setAwake] = useState(false);
  /** The running trick's number; null between tricks. */
  const running = useRef<number | null>(opening ? 1 : null);
  const swim = useRef<HTMLDivElement>(null);
  const tricks = useRef(opening ? 1 : 0);
  const lastTrick = useRef<Trick | null>(null);
  const taps = useRef<number[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const awakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnEl = useRef<HTMLDivElement>(null);
  const bodyEl = useRef<HTMLDivElement>(null);
  const particleEls = useRef<(SVGSVGElement | null)[]>([]);
  /** Dancing to her song: the session (the frame loop's), its number (a render), and what it shows. */
  const session = useRef<Session | null>(null);
  const [dancing, setDancing] = useState<number | null>(null);
  /** What the dance shows: its face, its tail's pace, and whether it's on its back (the mouth turns over with it). */
  type Look = { face: Face; tail: Tail; back: boolean };
  const [look, setLook] = useState<Look>({ face: "happy", tail: "fast", back: false });
  /** After a dance the swim starts again (a new swim: `key`) this far into its cycle, from where it stopped dancing. */
  const [resume, setResume] = useState<{ key: number; phase: number | null }>({ key: 0, phase: null });

  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
    return t;
  }, []);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const perform = useCallback(
    (name: Trick) => {
      const spec = TRICKS[name];
      const n = ++tricks.current;
      running.current = n;
      lastTrick.current = name;
      setTrick({ name, n, hold: !!spec.hold });
      const update = (patch: { face?: Face; hold?: boolean }) => setTrick((cur) => (cur?.n === n ? { ...cur, ...patch } : cur));
      for (const [at, face] of spec.faces ?? []) later(() => update({ face }), at);
      if (spec.hold) later(() => update({ hold: false }), spec.hold);
      later(() => {
        if (running.current !== n) return;
        running.current = null;
        setTrick(null);
      }, spec.ms);
    },
    [later],
  );

  /**
   * Stopping to swim is fine on the way across, not while it blows bubbles or turns at an end (0–15 % and 50–65 % of
   * the cycle, the bubbles' delays included): they would freeze.
   */
  const canHold = useCallback(() => {
    if (!ambient.cycle) return true;
    const t = swim.current?.getAnimations?.()[0]?.currentTime;
    if (typeof t !== "number") return false;
    const f = (t % (ambient.cycle * 1000)) / (ambient.cycle * 1000);
    return (f > 0.15 && f < 0.495) || (f > 0.65 && f < 0.995);
  }, [ambient]);

  useEffect(markOpened, []);

  const lieDown = useCallback(() => {
    const n = ++tricks.current;
    running.current = n;
    setTrick({ name: "playDead", n, face: "dead", hold: true });
  }, []);

  // Playing dead: now and then it opens the eye a little to see whether she is watching, then jumps back up.
  const lyingN = trick?.name === "playDead" ? trick.n : null;
  useEffect(() => {
    if (lyingN === null) return;
    const pending: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => pending.push(setTimeout(fn, ms));
    const face = (f: Face) => setTrick((cur) => (cur?.n === lyingN ? { ...cur, face: f } : cur));
    let t = between(FIRST_PEEK);
    for (let i = 0; i < PEEKS; i++) {
      at(t, () => face("peek"));
      at(t + PEEK_MS, () => face("dead"));
      t += PEEK_MS + between(i < PEEKS - 1 ? BETWEEN_PEEKS : GETS_UP);
    }
    at(t, () => {
      if (running.current === lyingN) perform("getUp");
    });
    return () => pending.forEach(clearTimeout);
  }, [lyingN, perform]);

  // Back in the app after a while: a chance to find it playing dead again (only mid-way across).
  useEffect(() => {
    if (still || sleepy) return;
    let hiddenAt: number | null = null;
    const onChange = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (
        hiddenAt !== null &&
        Date.now() - hiddenAt >= AWAY_MS &&
        !running.current &&
        !session.current &&
        canHold() &&
        playsDead({ ...mood, moment: null }, Math.random())
      )
        lieDown();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [still, sleepy, mood, canHold, lieDown]);

  // Her song: starting, it swims to its place and dances; stopping, it settles and swims on; at the end, a bow.
  const danceN = useRef(0);
  const finish = useCallback(
    (bow: boolean, phase: number) => {
      if (!session.current) return;
      session.current = null;
      setResume((r) => ({ key: r.key + 1, phase }));
      setDancing(null);
      if (bow) later(() => perform("bow"), 60);
    },
    [later, perform],
  );
  useEffect(() => {
    let ends = playerState().ends;
    const onPlayer = () => {
      const p = playerState();
      const ended = p.ends !== ends;
      ends = p.ends;
      const s = session.current;
      const dance = p.song?.dance;
      if (p.playing && dance && s?.stopping) {
        // played again while settling: back into the dance from where it is
        Object.assign(s, { stopping: null, fromX: s.last.x, startedAt: performance.now(), approachMs: APPROACH.base, arrivedAt: null, travel: s.last.facing < 0 ? -1 : 1 });
      } else if (p.playing && dance && !s && !still) {
        const swimEl = swim.current;
        const box = swimEl?.parentElement;
        if (!swimEl || !box) return;
        const fromX = new DOMMatrix(getComputedStyle(swimEl).transform).m41;
        const middle = (box.clientWidth - swimEl.offsetWidth) / 2;
        const toX = middle + dancePose(dance, songTime()).x * Math.max(0, middle - EDGE);
        const facing = turnEl.current ? new DOMMatrix(getComputedStyle(turnEl.current).transform).a : 1;
        const travel = Math.abs(toX - fromX) > 3 ? (toX > fromX ? 1 : -1) : facing < 0 ? -1 : 1;
        running.current = null;
        setTrick(null);
        setLook({ face: "happy", tail: "fast", back: false });
        session.current = {
          dance,
          fromX,
          startedAt: performance.now(),
          approachMs: Math.min(APPROACH.max, APPROACH.base + APPROACH.perPx * Math.abs(toX - fromX)),
          travel,
          arrivedAt: null,
          last: { x: fromX, facing: travel, y: 0, rotate: 0, sx: 1, sy: 1 },
          stopping: null,
        };
        setDancing(++danceN.current);
      } else if (s && !s.stopping && (!p.playing || dance !== s.dance)) {
        s.stopping = { at: performance.now(), bow: ended, from: s.last };
      } else if (s?.stopping && ended) {
        s.stopping.bow = true;
      }
    };
    onPlayer();
    return subscribePlayer(onPlayer);
  }, [still]);

  // The dance, frame by frame: where it is, which way it faces, how it holds itself, its face, and what rises.
  useLayoutEffect(() => {
    const s = session.current;
    const swimEl = swim.current;
    const box = swimEl?.parentElement;
    const turn = turnEl.current;
    const body = bodyEl.current;
    if (dancing === null || !s || !swimEl || !box || !turn || !body) return;
    let raf = 0;
    let shown: Look = { face: "happy", tail: "fast", back: false };
    const show = (next: Look) => {
      if (next.face === shown.face && next.tail === shown.tail && next.back === shown.back) return;
      shown = next;
      setLook(next);
    };
    const frame = () => {
      const now = performance.now();
      const w = swimEl.offsetWidth;
      const h = swimEl.offsetHeight;
      const middle = (box.clientWidth - w) / 2;
      const range = Math.max(0, middle - EDGE);
      const pose = dancePose(s.dance, songTime());
      let next: Shown;
      let look: Look;
      if (s.stopping) {
        const q = Math.min(1, (now - s.stopping.at) / SETTLE);
        const k = 1 - easeInOut(q);
        const f = s.stopping.from;
        const x = sleepy ? f.x + (middle - f.x) * (1 - k) : f.x;
        next = { x, facing: f.facing < 0 ? -1 : 1, y: f.y * k, rotate: near(f.rotate) * k, sx: 1 + (f.sx - 1) * k, sy: 1 + (f.sy - 1) * k };
        look = { face: "open", tail: "beat", back: next.sy < 0 };
        if (q >= 1) return finish(s.stopping.bow, swimPhase(x / Math.max(1, 2 * middle), next.facing));
      } else {
        const placeX = middle + pose.x * range;
        const a = Math.min(1, (now - s.startedAt) / s.approachMs);
        if (a < 1) {
          next = { x: s.fromX + (placeX - s.fromX) * easeInOut(a), facing: s.travel, y: 0, rotate: 0, sx: 1, sy: 1 };
          look = { face: "happy", tail: "fast", back: false };
        } else {
          s.arrivedAt ??= now;
          const e = Math.min(1, (now - s.arrivedAt) / EASE_IN);
          // arriving facing the other way than the dance: it turns round as it eases in
          const facing = Math.sign(pose.facing) !== s.travel && e < 1 ? s.travel * Math.cos(Math.PI * e) : pose.facing;
          next = { x: placeX, facing, y: pose.y * e, rotate: pose.rotate * e, sx: 1 + (pose.sx - 1) * e, sy: 1 + (pose.sy - 1) * e };
          look = { face: pose.face, tail: pose.tail, back: next.sy < 0 };
        }
      }
      s.last = next;
      swimEl.style.transform = `translateX(${next.x}px)`;
      turn.style.transform = `scaleX(${next.facing})`;
      body.style.transform = `translateY(${next.y}px) rotate(${next.rotate}deg) scale(${next.sx}, ${next.sy})`;
      show(look);
      // particles stay where they were sent up, as it swims on
      const particles = s.stopping || s.arrivedAt === null ? [] : danceParticles(s.dance, songTime());
      const top = box.clientHeight - h + 0.22 * h - 6;
      particleEls.current.forEach((el, i) => {
        if (!el) return;
        const p = particles[i];
        el.style.opacity = p ? String(p.opacity) : "0";
        if (!p) return;
        if (el.dataset.kind !== p.kind) {
          const look = PARTICLES[p.kind];
          el.dataset.kind = p.kind;
          const path = el.querySelector("path");
          path?.setAttribute("d", look.d);
          path?.setAttribute("fill", look.fill);
          path?.setAttribute("stroke", look.stroke ?? "none");
        }
        const left = middle + p.from * range + w * (p.side < 0 ? 0.4 : 0.6) + p.dx - 6;
        el.style.transform = `translate(${left}px, ${top + p.dy}px) scale(${p.scale})`;
      });
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [dancing, finish, sleepy]);

  const wake = useCallback(() => {
    setAwake(true);
    if (awakeTimer.current) clearTimeout(awakeTimer.current);
    awakeTimer.current = later(() => setAwake(false), AWAKE_MS);
  }, [later]);

  // Arriving at Dnes: the moment of the day, once.
  useEffect(() => {
    const moment = mood.moment;
    if (still || !moment || opening || session.current) return;
    const t = setTimeout(() => perform(moment), 600);
    return () => clearTimeout(t);
  }, [mood.moment, still, opening, perform]);

  // Tricks of its own, now and then.
  useEffect(() => {
    if (still || ambient.tricks.length === 0) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      const [lo, hi] = ambient.every;
      t = setTimeout(
        () => {
          if (!running.current && !session.current) perform(pick(ambient.tricks, lastTrick.current));
          next();
        },
        (lo + Math.random() * (hi - lo)) * 1000,
      );
    };
    next();
    return () => clearTimeout(t);
  }, [ambient, still, perform]);

  const tap = (e: PointerEvent<HTMLDivElement>) => {
    if (still || e.button !== 0 || session.current) return;
    const at = e.timeStamp;
    taps.current = [...taps.current.filter((t) => at - t < DIZZY_WITHIN_MS), at];
    if (taps.current.length >= DIZZY_TAPS) {
      taps.current = [];
      if (sleepy) wake();
      perform("dizzy");
      return;
    }
    // Caught playing dead: it gets up at once.
    if (trick?.name === "playDead") {
      perform("getUp");
      return;
    }
    if (running.current) return;
    if (sleepy && !awake) {
      wake();
      perform("wake");
      return;
    }
    if (sleepy) wake();
    perform(pick(TAP_TRICKS, lastTrick.current));
  };

  const current = trick && trick.name !== "playDead" ? TRICKS[trick.name] : null;
  const face: Face = dancing !== null ? look.face : (trick?.face ?? current?.face ?? (sleepy && !awake ? "closed" : "open"));
  /** On its back (playing dead, or flopped in the dance): the mouth turns over with it, so it still smiles. */
  const onBack = dancing !== null ? look.back : face === "dead" || face === "peek";
  /** Playing dead: the swim, the bubbles, tail, fin and bobbing all stop. */
  const hold = trick?.hold ? ({ animationPlayState: "paused" } as const) : null;
  const hearts = Math.min(3, (mood.streak >= 7 ? 2 : mood.streak >= 3 ? 1 : 0) + (mood.ambient === "happy" ? 1 : 0));
  /**
   * Lying there since the app opened, it is part-way through a swim cycle; after a dance, it swims on from the middle
   * (the bubbles keep their own delays).
   */
  const lead = (resume.phase ?? (opening && resume.key === 0 ? LIES_AT : 0)) * ambient.cycle;
  const cycle = { animationDuration: `${ambient.cycle}s`, animationDelay: `${-lead}s`, ...hold };
  const tail = dancing !== null ? DANCE_TAIL[look.tail] : ambient.tail;
  const fin = dancing !== null ? DANCE_FIN[look.tail] : ambient.fin;
  const lineCaps = { fill: "none", stroke: INK, strokeLinecap: "round" } as const;

  return (
    <div aria-hidden data-mood={mood.ambient} className={`pointer-events-none relative @container ${className}`}>
      <div
        key={resume.key}
        ref={swim}
        className={`absolute bottom-0 left-0 aspect-[2/1] w-[104px] lg:w-[112px] ${sleepy || dancing !== null ? "" : "animate-narwhal-swim"}`}
        style={dancing !== null ? undefined : sleepy ? { transform: "translateX(calc(50cqw - 50%))" } : cycle}
      >
        <div
          ref={turnEl}
          className={`relative size-full ${sleepy || dancing !== null ? "" : "animate-narwhal-turn"}`}
          style={sleepy || dancing !== null ? undefined : cycle}
        >
          <div
            ref={bodyEl}
            data-narwhal
            data-trick={trick?.name}
            data-dancing={dancing !== null ? look.face : undefined}
            onPointerDown={tap}
            className="pointer-events-auto size-full origin-[50%_70%] cursor-pointer touch-manipulation select-none"
            style={
              dancing !== null
                ? undefined
                : trick?.name === "playDead"
                  ? { transform: LYING }
                  : current
                    ? { animation: `${current.keyframes} ${current.ms}ms ease-in-out` }
                    : undefined
            }
          >
            <svg
              viewBox="0 0 120 60"
              className={`size-full overflow-visible ${dancing !== null ? "" : "animate-narwhal-bob"}`}
              style={{ animationDuration: `${ambient.bob}s`, ...hold }}
            >
              <defs>
                <clipPath id="narwhal-body">
                  <path d={BODY} />
                </clipPath>
                <clipPath id="narwhal-tusk">
                  <path d={TUSK} />
                </clipPath>
              </defs>
              <path
                d="M28 33.5 C21 29.5 15 22 8 21.5 C9.5 27.5 13.5 31.5 18 34 C13.5 36.5 9.5 40.5 8 46.5 C15 46 21 38.5 28 35.5 Z"
                fill="#c4d3cf"
                className="origin-right animate-narwhal-tail [transform-box:fill-box]"
                style={{ animationDuration: `${tail}s`, ...hold }}
              />
              {/* the tusk: an ivory spike growing out of the head, with spiral grooves */}
              <g transform="translate(95 30.4) rotate(-23)">
                <path d={TUSK} fill="#f4ecd4" />
                <g clipPath="url(#narwhal-tusk)" stroke="#cbbd92" strokeWidth={1.1}>
                  {GROOVES.map((x) => (
                    <line key={x} x1={x - 1.4} y1={-3.5} x2={x + 1.4} y2={3.5} />
                  ))}
                </g>
              </g>
              <path d={BODY} fill="#c4d3cf" />
              <g clipPath="url(#narwhal-body)">
                <ellipse cx={66} cy={55} rx={40} ry={10.5} fill="#eef3ee" />
                <g fill="#a7bab4">
                  <ellipse cx={47} cy={24} rx={2.4} ry={1.5} transform="rotate(-15 47 24)" />
                  <ellipse cx={57} cy={20.5} rx={1.9} ry={1.2} />
                  <ellipse cx={40} cy={28.5} rx={1.6} ry={1.1} transform="rotate(-25 40 28.5)" />
                  <ellipse cx={66} cy={18.8} rx={1.4} ry={0.9} />
                </g>
              </g>
              <path d="M70.5 17.2 q2 -1.4 4 0" fill="none" stroke="#8fa59e" strokeWidth={1.2} strokeLinecap="round" />
              <path
                d="M64 44 C63 50 58 54.5 53 55 C55 50.5 58.5 46.5 63 43 Z"
                fill="#b3c5bf"
                className="origin-top-right animate-narwhal-fin [transform-box:fill-box]"
                style={{ animationDuration: `${fin}s`, ...hold }}
              />
              {face === "open" && (
                <g className="animate-narwhal-blink [transform-box:fill-box] origin-center">
                  <circle cx={85} cy={29} r={2.7} fill={INK} />
                  <circle cx={86} cy={28} r={0.9} fill="#fff" />
                </g>
              )}
              {face === "closed" && <path d="M82.3 28.6q2.7 2.4 5.4 0" {...lineCaps} strokeWidth={1.5} />}
              {face === "dead" && <path d="M82.9 26.9l4.2 4.2M87.1 26.9l-4.2 4.2" {...lineCaps} strokeWidth={1.5} />}
              {/* peeking: the eye opened part-way under a lowered lid */}
              {face === "peek" && (
                <g>
                  <path d="M82.42 28.2A2.7 2.7 0 1 0 87.58 28.2Z" fill={INK} />
                  <circle cx={86.1} cy={29.7} r={0.85} fill="#fff" />
                  <path d="M81.7 28.2h6.6" {...lineCaps} strokeWidth={1.5} />
                </g>
              )}
              {face === "happy" && <path d="M82.3 30.3q2.7-3.2 5.4 0" {...lineCaps} strokeWidth={1.5} />}
              {face === "dizzy" && (
                <path
                  d={SPIRAL}
                  {...lineCaps}
                  strokeWidth={0.9}
                  className="origin-center [transform-box:fill-box]"
                  style={{ animation: "narwhal-twirl 0.7s linear infinite" }}
                />
              )}
              {mood.ambient === "busy" && (
                <g {...lineCaps} strokeWidth={0.9}>
                  <circle cx={85.4} cy={29} r={4.5} fill="#fff" fillOpacity={0.2} />
                  <path d="M81 27.9 L73.8 25.6" />
                  <path d="M89.8 28.1 q1.3 -0.9 2.6 -0.6" />
                </g>
              )}
              <ellipse cx={89.5} cy={36.5} rx={4} ry={2.2} fill={PINK} fillOpacity={0.85} />
              {/* on its back the drawing is upside down: the mouth turns over with it, so it still smiles, tongue out */}
              <g transform={onBack ? "matrix(1 0 0 -1 0 78.2)" : undefined}>
                {onBack && <path d="M95 39.6C94.8 42.6 95.8 44 96.9 44S98.4 42.3 97.6 38.8Z" fill={TONGUE} />}
                {face === "happy" ? (
                  <path d="M92.8 38.2q2.4 4 4.8 0Z" fill={INK} />
                ) : (
                  <path d="M93 38.6 q2.3 2.2 4.6 0" {...lineCaps} strokeWidth={1.4} />
                )}
              </g>
            </svg>
          </div>
          {!sleepy &&
            dancing === null &&
            BUBBLES.map((b, i) => {
              const style = {
                width: b.size,
                height: b.size,
                left: `calc(${b.x}% - ${b.size / 2}px)`,
                top: `calc(26% - ${b.size / 2}px)`,
                ...cycle,
                animationDelay: `${b.delay - lead}s`,
              };
              return HEARTS_FIRST.indexOf(i) < hearts ? (
                <svg key={b.delay} viewBox="0 0 10 9" className="absolute opacity-0 animate-narwhal-bubble" style={style}>
                  <path d={HEART} fill={PINK} />
                </svg>
              ) : (
                <span key={b.delay} className="absolute rounded-full border-[1.5px] border-cream/75 bg-cream/15 opacity-0 animate-narwhal-bubble" style={style} />
              );
            })}
          {sleepy &&
            !awake &&
            dancing === null &&
            ZEDS.map((z) => (
              <svg
                key={z.delay}
                viewBox="0 0 8 8"
                className="absolute opacity-0"
                style={{ width: z.size, height: z.size, left: "64%", top: "2%", animation: `narwhal-z 3.3s ease-out ${z.delay}s infinite` }}
              >
                <path d={ZED} fill="none" stroke={CREAM} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ))}
          {trick && current?.burst && <Burst key={trick.n} party={current.burst === "party"} />}
        </div>
      </div>
      {/* while it dances: what rises from its blowhole (placed frame by frame) */}
      {dancing !== null &&
        Array.from({ length: PARTICLE_POOL }, (_, i) => (
          <svg
            key={i}
            ref={(el) => {
              particleEls.current[i] = el;
            }}
            viewBox="0 0 12 12"
            className="absolute top-0 left-0 size-3 overflow-visible opacity-0"
          >
            <path d={NOTE} fill={CREAM} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ))}
    </div>
  );
}

/** Hearts rising from the blowhole; at a party, sparkles round the narwhal too. */
function Burst({ party }: { party: boolean }) {
  return (
    <>
      {(party ? PARTY_HEARTS : [{ dx: 4, delay: 0 }]).map((h) => (
        <svg
          key={h.delay}
          viewBox="0 0 10 9"
          className="absolute opacity-0"
          style={
            {
              width: 10,
              height: 9,
              left: "calc(60% - 5px)",
              top: "calc(22% - 4.5px)",
              "--dx": `${h.dx}px`,
              animation: `narwhal-rise ${party ? 1.3 : 1}s ease-out ${h.delay}s`,
            } as CSSProperties
          }
        >
          <path d={HEART} fill={PINK} />
        </svg>
      ))}
      {party &&
        SPARKLES.map((s) => (
          <svg
            key={`${s.x} ${s.y}`}
            viewBox="0 0 10 10"
            className="absolute opacity-0"
            style={{
              width: s.size,
              height: s.size,
              left: `calc(${s.x}% - ${s.size / 2}px)`,
              top: `calc(${s.y}% - ${s.size / 2}px)`,
              animation: `narwhal-pop 0.9s ease-out ${s.delay}s`,
            }}
          >
            <path d={SPARKLE} fill={GOLD} />
          </svg>
        ))}
    </>
  );
}
