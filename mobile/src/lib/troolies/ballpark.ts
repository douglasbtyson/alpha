/**
 * Ballpark: how many, or how much, really? A dial of powers of ten, and around it a swarm of whatever
 * it counts, which you fly back from as the number grows (docs/troolies.md). What counts as a hit and
 * what it's worth, how a number is written, how the dial moves, and where everything in the swarm is.
 * No React Native imports, so it is unit-tested.
 */
import { seeded } from "../stars";
import { SCORE } from "./game";
import { commas } from "./quotes";
import type { Guess } from "./types";

export const PARK = {
  /** Half of it to twice it is a hit: the one rule there is. */
  reach: 2,
  /** This near, as a share of it, is on the nose. */
  nose: 0.1,
  /** Two shots: after a first one that's out, only which way it is, and "way" from this many times off. */
  shots: 2,
  way: 30,
  /** Points of drag for ten times as many, and how far a flick carries on (ms of its speed). */
  perTen: 132,
  carry: 230,
} as const;

/** How far either side of the needle still counts, in powers of ten. */
export const REACH = Math.log10(PARK.reach);

/** Which of the two shots a guess is. */
export type Shot = 1 | 2;

/** Whether a guess is in the ballpark: from half of it to twice it. */
export const inPark = (said: number, n: number): boolean => said * PARK.reach >= n && said <= n * PARK.reach;

/** Whether it's on the nose. */
export const onNose = (said: number, n: number): boolean => Math.abs(said - n) <= n * PARK.nose;

/** What a guess is worth: more the closer it is, the most on the nose, and half of either on the second shot. */
export function parkPoints(said: number, n: number, shot: Shot): number {
  if (!inPark(said, n)) return 0;
  const full = onNose(said, n) ? SCORE.parkNose : SCORE.park * (1 - 0.6 * Math.abs(Math.log2(said / n)));
  return Math.round(full / shot / 10) * 10;
}

/** How many of the ruler's marks (1 to 9 of each power of ten) are behind a place on the dial: it ticks as this changes. */
export function marksPast(v: number): number {
  const tens = Math.floor(v + 1e-9);
  return tens * 9 + Math.floor(10 ** (v - tens) + 1e-6) - 1;
}

/** The number at a place on the dial (a power of ten): whole, and with two figures that count, as people guess. */
export function numberAt(v: number): number {
  const x = 10 ** v;
  if (x < 10) return Math.max(1, Math.round(x));
  const p = 10 ** (Math.floor(Math.log10(x) + 1e-9) - 1);
  return Math.round(x / p) * p;
}

/** The next number up or down for the arrows at the ends of the ruler: about a twentieth more or less. */
export function nudged(n: number, by: 1 | -1): number {
  const p = n < 10 ? 1 : 10 ** (Math.floor(Math.log10(n) + 1e-9) - 1);
  return Math.max(1, n + by * Math.max(1, Math.round((n / p) * 0.05)) * p);
}

/** The next round number up or down, for VoiceOver: 1, 2, 5, 10, 20, 50… */
export function roundStep(n: number, by: 1 | -1): number {
  const list = [1, 2, 5, 10];
  const p = 10 ** Math.floor(Math.log10(n) + 1e-9);
  const m = n / p;
  if (by > 0) return list.find((x) => x > m + 1e-9)! * p;
  const down = [...list].reverse().find((x) => x < m - 1e-9);
  return Math.max(1, down === undefined ? p / 2 : down * p);
}

export { commas };

const SIZES = [
  { from: 1e12, word: "trillion", letter: "T" },
  { from: 1e9, word: "billion", letter: "B" },
  { from: 1e6, word: "million", letter: "M" },
] as const;

/** A number as people write it: its figures, and the word after them from a million on. `$` before money. */
export function written(n: number, unit: string): { figures: string; word: string; letter: string } {
  const sign = unit === "$" ? "$" : "";
  const size = SIZES.find((s) => n >= s.from);
  if (size) return { figures: `${sign}${Number((n / size.from).toPrecision(3))}`, word: size.word, letter: size.letter };
  const whole = Math.floor(n + 1e-9);
  const cents = Math.round((n - whole) * 100);
  return { figures: `${sign}${commas(whole)}${cents > 0 ? `.${String(cents).padStart(2, "0")}` : ""}`, word: "", letter: "" };
}

/** In a sentence: "413,793", "$12.1 million". */
export function inWords(n: number, unit = ""): string {
  const w = written(n, unit);
  return w.word ? `${w.figures} ${w.word}` : w.figures;
}

/** As short as it goes, for the stamp and the button: "$12.1M". */
export function inShort(n: number, unit = ""): string {
  const w = written(n, unit);
  return w.figures + w.letter;
}

/** What it counts, where that isn't said by a dollar sign. Just the one of it, for one: "cup of water". */
export function counted(s: Pick<Guess, "unit">, n = 2): string {
  if (s.unit === "$") return "";
  return n === 1 ? s.unit.replace(/^people$/, "person").replace(/s(?= (?:of|a|an) |$)/, "") : s.unit;
}

/** The number beside its question, as in My Sky: with what it counts, unless the question says that ("53 cents", "18,000"). */
export function told(s: Pick<Guess, "say" | "n" | "unit">): string {
  const n = inShort(s.n, s.unit);
  return s.unit === "$" || s.say.toLowerCase().includes(s.unit.toLowerCase()) ? n : `${n} ${counted(s, s.n)}`;
}

/** How far off a guess was, in words: "9.2 times too low". */
export function farOff(said: number, n: number): string {
  const r = Math.max(said, n) / Math.min(said, n);
  const way = said < n ? "low" : "high";
  if (r < 2.2) return `just too ${way}`;
  return `${r < 9.95 ? Number(r.toFixed(1)) : inWords(numberAt(Math.log10(r)))} times too ${way}`;
}

/** Under the real number, big, on the answer card: what it counts, and how your own compared ("people · you said 300 · near enough!"), unless it's the very same number. */
export function beside(s: Pick<Guess, "n" | "unit">, said: number, cheer: string): string {
  const same = cheer && inWords(said, s.unit) === inWords(s.n, s.unit);
  const yours = same ? "" : `you said ${inWords(said, s.unit)}${cheer ? "" : `: ${farOff(said, s.n)}`}`;
  const all = [counted(s, s.n), yours, cheer ? `${cheer[0]!.toLowerCase()}${cheer.slice(1)}` : ""].filter(Boolean).join("\u00a0· ");
  return s.unit === "$" ? `${all[0]!.toUpperCase()}${all.slice(1)}` : all;
}

/** What's called out after a first shot that missed: which way it is, and whether it's a long way. */
export function callOf(said: number, n: number): { up: boolean; way: boolean } {
  return { up: said < n, way: Math.max(said, n) / Math.min(said, n) >= PARK.way };
}

/** The part of the dial that's still open: all of it, or once a first shot (`missed`) is out, what's past the stretch that one ruled out. */
export function openOf(s: Pick<Guess, "from" | "to" | "n">, missed: number | null): [number, number] {
  const [lo, hi] = [Math.log10(s.from), Math.log10(s.to)];
  if (missed === null) return [lo, hi];
  return missed < s.n ? [Math.min(hi, Math.log10(missed) + REACH), hi] : [lo, Math.max(lo, Math.log10(missed) - REACH)];
}

/** Where a finger may take the dial (powers of ten): over what's open, and back to a first shot that missed, which is where that one leaves it. */
export function freeOf(s: Pick<Guess, "from" | "to" | "n">, missed: number | null): [number, number] {
  const [lo, hi] = openOf(s, missed);
  return missed === null ? [lo, hi] : [Math.min(lo, Math.log10(missed)), Math.max(hi, Math.log10(missed))];
}

/** Whether a place on the dial is on what a first shot ruled out: there's nothing to lock in there. (A number is shown rounded, so where what's open begins it may be just short of it.) */
export function shutAt(s: Pick<Guess, "from" | "to" | "n">, missed: number | null, place: number): boolean {
  const [lo, hi] = openOf(s, missed);
  return place < lo - REACH * 0.08 || place > hi + REACH * 0.08;
}

/**
 * Where one that was left partway picks up again, by the shots that were `locked` in: the first one's
 * miss, if it missed, and the shot that settled it, if one did (its number was already running on to the
 * real one).
 */
export function leftAt(locked: readonly number[], n: number): { missed: number | null; settled: number | null } {
  const [first, second] = locked;
  if (first === undefined) return { missed: null, settled: null };
  return inPark(first, n) ? { missed: null, settled: first } : { missed: first, settled: second ?? null };
}

/** How long the dial takes to run on to the real number, by how many powers of ten it is (ms). */
export const runMs = (tens: number): number => (tens < 0.02 ? 260 : Math.min(2300, 820 + tens * 460));

/** The marks on the ruler: each power of ten, with its number, and the 2 to 9 between them. */
export function marksOn(s: Pick<Guess, "from" | "to" | "unit">): { at: number; big: boolean; label: string }[] {
  const out: { at: number; big: boolean; label: string }[] = [];
  const [lo, hi] = [Math.round(Math.log10(s.from)), Math.round(Math.log10(s.to))];
  for (let d = lo; d <= hi; d++) {
    out.push({ at: d, big: true, label: inWords(10 ** d, s.unit) });
    if (d < hi) for (let k = 2; k < 10; k++) out.push({ at: d + Math.log10(k), big: false, label: "" });
  }
  return out;
}

// The swarm.

export const SWARM = {
  /** Up to this many, every one of them is there. Past it, wreaths of more and more of them come in from outside. */
  each: 100,
  /** How much everything shrinks for ten times as many (a power of ten): it all stays the same size together, so each has less room. */
  shrink: 0.5,
  /** The largest one is drawn (points): only ever scaled down from the size it's drawn at. */
  largest: 88,
  /** One of a hundred, as a share of how far the swarm reaches. */
  of100: 0.128,
  /** A new wreath for every this many powers of ten, in this many pieces. */
  every: 0.5,
  pieces: 9,
} as const;

const TURN = Math.PI * (3 - Math.sqrt(5));

export interface Bit {
  /** Where it is, as a share of how far the swarm reaches when there are a hundred. */
  x: number;
  y: number;
  /** A little askew, in degrees. */
  tilt: number;
}

/** Where each of the first hundred is: like the seeds of a sunflower, so any number of them fills a disc evenly. */
export function seedsOf(seed: number): Bit[] {
  const rand = seeded(seed);
  return Array.from({ length: SWARM.each }, (_, k) => {
    const r = Math.sqrt((k + 0.5) / SWARM.each);
    return { x: r * Math.cos(k * TURN), y: r * Math.sin(k * TURN), tilt: Math.round((rand() - 0.5) * 50) };
  });
}

/** How far the first `n` of them have to be moved to sit around the middle (from about a dozen on, they do). */
export function centerOf(seeds: readonly Bit[], n: number): { x: number; y: number } {
  const some = seeds.slice(0, Math.max(1, Math.min(n, seeds.length)));
  const mean = (f: (b: Bit) => number) => some.reduce((a, b) => a + f(b), 0) / some.length;
  return { x: -mean((b) => b.x), y: -mean((b) => b.y) };
}

/** How much larger than at a hundred the first hundred are drawn, at a place on the dial. `reach`: how far out the swarm goes (points). */
export const seedScale = (v: number, reach: number): number => Math.min(SWARM.largest / (SWARM.of100 * reach), 10 ** ((2 - v) * SWARM.shrink));

export interface Wreath {
  /** Where on the dial it's all the way in: it's the outside of the swarm then. */
  at: number;
  /** The size one of them is drawn (points), and the rows and columns in each piece. */
  size: number;
  rows: number;
  cols: number;
  /** Where its first piece is (radians): each wreath is turned a little further than the last. */
  turn: number;
}

/** The size of one of them in a wreath, at the edge of the swarm: smaller the more there are, so a million looks like more than a thousand. */
export const wreathSize = (at: number, reach: number): number => Math.max(6.5, (reach / 140) * (17.5 - (at - 2) * 2));

/** The room one takes up, across and down, in shares of its size. */
export const ROOM = 1.32;

/** The wreaths of a dial, from the first past a hundred to its end. `reach`: how far out the swarm goes (points). */
export function wreathsOf(s: Pick<Guess, "from" | "to">, reach: number): Wreath[] {
  const out: Wreath[] = [];
  const inner = 10 ** (-SWARM.every * SWARM.shrink);
  const mid = (reach * (1 + inner)) / 2;
  // (Those long gone into the middle by the time the dial starts aren't drawn at all.)
  for (let at = Math.max(2, Math.log10(s.from) - 2) + SWARM.every, i = 0; at <= Math.log10(s.to) + SWARM.every + 1e-9; at += SWARM.every, i++) {
    const size = wreathSize(at, reach);
    out.push({
      at,
      size,
      rows: Math.max(1, Math.round((reach * (1 - inner)) / (size * ROOM))),
      cols: Math.max(1, Math.round((2 * Math.PI * mid) / SWARM.pieces / (size * ROOM))),
      turn: i * TURN,
    });
  }
  return out;
}

/** How big a wreath is drawn, as a share of its size when it's just come in, `past` powers of ten later (or before). */
export const wreathScale = (past: number): number => 10 ** (-past * SWARM.shrink);

/** Where to sample `wreathScale` for Animated, in powers of ten past the moment it's in; and how visible it is there. */
export const WREATH_AT = [-0.5, -0.36, -0.2, 0, 0.2, 0.4, 0.65, 0.9, 1.2, 1.6, 2.1, 2.8, 3] as const;
export const WREATH_SEEN = [0, 0.35, 0.8, 1, 1, 1, 1, 1, 1, 0.9, 0.7, 0.3, 0] as const;
