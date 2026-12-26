/**
 * Twisted (docs/troolies.md): a true story with all three of its bits wrong: "A snail from China needed a
 * taxi to finish one marathon." Each of them is a wheel, as on a combination lock: a tap turns it, and
 * what it came with is gone for good. What's left on it is what's so, and one more lie, a believable one;
 * the one that isn't in its window is under it, small ("or Siri"), so both can be read without a tap.
 * Lock the three of them in, and you're told how many are right, not which. Three tries, and the story is
 * one you haven't heard, so it takes more than one: what a try tells you is the game. (Once there are
 * none of those left, it's one you were told the longest ago. The odd bits come back to you at once then;
 * it's the dull one, where or when or how many, that holds out.) The sentences are the ones of Your Turn
 * to Lie and Pass the Lie. No React Native imports, so it is unit-tested.
 */
import { SLIPS, asBend, bare, bentAt } from "./bend";
import { TILE, fibSize, laidOut, type Chunk } from "./fib";
import { lineSize, lineWidth, type Layout } from "./layout";
import type { Claim, Part, Slip, Twisted, Wheel } from "./types";

export const WHEELS = 3;
export const TRIES = 3;

/** On which of the wheels what's so comes up first is a number, a bit of it for each: 0 on none of them, 7 on all. */
export const TWISTS = 2 ** WHEELS;
export const isTwisted = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < TWISTS;
/** Which of them it is, from a number between 0 and 1. Never on all of them, or a tap on each would do, nor on none, which would tell as much. */
export const twistFrom = (r: number): number => 1 + Math.floor(r * (TWISTS - 2));

/** A Troo or Lie's story, twisted, or null when it has no sentence for it. */
export function asTwisted(s: Claim, twist: number): Twisted | null {
  const bend = asBend(s);
  if (!bend) return null;
  const { parts, ...told } = bend;
  const wheels = parts
    .flatMap((p, bit) => (p.bit ? [{ p, bit }] : []))
    .map(({ p, bit }, i): Wheel => {
      const other = (p.slip ? p.other : p.plain) ?? "";
      const first = Boolean(twist & (1 << i));
      return { bit, wrong: p.fib!, oo: p.mum ?? p.oo!, on: first ? [p.text, other] : [other, p.text], so: first ? 0 : 1, ...(p.slip ? { slip: p.slip } : {}) };
    });
  if (wheels.length !== WHEELS || wheels.some((w) => w.on.includes(""))) return null;
  return { ...told, kind: "twisted", parts: bentAt(parts, null), wheels, twist };
}

/** How far a wheel is turned: not at all (null), or to the first or the second of the two things left on it. After so many turns, it's this. */
export type Turned = 0 | 1 | null;
export const turnedBy = (n: number): Turned => (n < 1 ? null : (((n - 1) % 2) as 0 | 1));
/** What it shows. */
export const shownOn = (w: Pick<Wheel, "wrong" | "on">, at: Turned): string => (at === null ? w.wrong : w.on[at]);

/** The sentence as it reads with the wheels turned like that. */
export function reads(parts: readonly Part[], wheels: readonly Wheel[], at: readonly Turned[]): string {
  return parts
    .map((p, i) => {
      const nth = wheels.findIndex((w) => w.bit === i);
      return nth < 0 ? p.text : shownOn(wheels[nth]!, at[nth] ?? null);
    })
    .join("");
}

/** A try: how far each wheel was turned. As it's kept (`Run.locked`) it's a number from 1. */
export type Try = readonly (0 | 1)[];
export const keptAs = (at: Try): number => 1 + at.reduce<number>((n, a, i) => n + a * 2 ** i, 0);
export const tryFrom = (kept: number): Try => Array.from({ length: WHEELS }, (_, i) => (((kept - 1) >> i) & 1) as 0 | 1);

/** How many of a try's three are right. */
export const rightIn = (wheels: readonly Wheel[], at: Try): number => wheels.filter((w, i) => at[i] === w.so).length;

/** How it stands, going by the tries that were kept. */
export interface Standing {
  tries: { at: Try; right: number }[];
  /** All three right, or no try left. */
  over: boolean;
  ok: boolean;
}
export function standing(wheels: readonly Wheel[], kept: readonly number[]): Standing {
  const tries = kept.slice(0, TRIES).map((n) => {
    const at = tryFrom(n);
    return { at, right: rightIn(wheels, at) };
  });
  const ok = tries.some((t) => t.right === WHEELS);
  return { tries, ok, over: ok || tries.length === TRIES };
}

/** A miss by next to nothing: out of tries, with one of them all but it. */
export const nearly = (wheels: readonly Wheel[], kept: readonly number[]): boolean => {
  const { ok, over, tries } = standing(wheels, kept);
  return over && !ok && tries.some((t) => t.right === WHEELS - 1);
};

/** What's on the button until it can be locked: how many wheels are still as they came. */
export const leftText = (at: readonly Turned[]): string => `${at.filter((x) => x === null).length} TO TURN`;

/** What a try comes to, in the raised lettering. */
export const countText = (right: number): string => `${right} OF ${WHEELS}`;

/** The dull bit, when it was all that was still wrong the last time it wasn't right yet: the odd ones had come back to you. */
export function heldOut(wheels: readonly Wheel[], { tries }: Pick<Standing, "tries">): Slip | null {
  const last = tries.filter((t) => t.right < WHEELS).at(-1);
  const wrong = last ? wheels.filter((w, i) => last.at[i] !== w.so) : [];
  return wrong.length === 1 ? (wrong[0]!.slip ?? null) : null;
}

/** What its answer card says of that, when it held out to the end; of how many tries it took; and of how it stood at the last one. */
export const heldText = (slip: Slip): string => SLIPS[slip].nobody;
export const tryText = (nth: number): string => ["First try.", "On the second try.", "On the third try."][nth - 1]!;
export const endText = (right: number): string => (right ? `${right} of ${WHEELS} right, in the end.` : "None right, in the end.");

/** The ridges at a wheel's ends keep this clear of its words (in letters' heights). */
const RIDGE = 0.28;
/** And how much wider than a letter a figure is, which only shows where there's no room to spare. */
const FIGURE = 0.05;
/** The sentence as it's laid out: each wheel as wide as the widest thing on it, so nothing moves when one is turned. */
export const windows = (parts: readonly Part[], wheels: readonly Wheel[]): Part[] =>
  parts.map((p, i) => {
    const w = wheels.find((x) => x.bit === i);
    return w ? { text: w.on[w.so], bit: true, em: Math.max(...[w.wrong, ...w.on].map((x) => lineWidth(x) + FIGURE * (x.match(/[$\d]/g)?.length ?? 0))) + RIDGE } : { text: p.text };
  });

/** Where everything goes on a screen (points): Oo, what there is to do, the lock with its lamps on its top edge, and under it a line for each try. `room`: how high the lock can be. */
export function lockSpots(l: Pick<Layout, "small" | "route" | "cw" | "next">) {
  const { small } = l;
  const eye = small ? 44 : 54;
  const ooTop = l.route + (small ? 9 : 34);
  const headTop = ooTop + eye + (small ? 5 : 10);
  const headH = small ? 48 : 68;
  const lamp = small ? 13 : 16;
  const plate = lamp + (small ? 10 : 12);
  const row = small ? 21 : 25;
  const top = headTop + headH + plate / 2 + (small ? 3 : 8);
  const gap = small ? 8 : 14;
  return { eye, ooTop, headTop, headH, lamp, plate, row, top, gap, room: l.next.y - (small ? 9 : 18) - TRIES * row - gap - top, width: l.cw - (small ? 20 : 30), pad: small ? 12 : 17, over: small ? 5 : 8 };
}

/** The sentence's letters, the largest that fit (points). */
const SIZES = { small: [24, 23, 22, 21, 20, 19, 18, 17, 16, 15], large: [30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16] };
/** How thick a wheel is: how far its darker underside shows (points). */
export const thickOf = (size: number): number => Math.max(3, Math.round(size * 0.17));
/** The other thing on a wheel, under it: how big its letters are, how high its line is, and where that starts, under the wheel's top (points). */
export function underOf(size: number) {
  const letters = Math.max(11.5, size * 0.58);
  return { letters, h: letters * 1.26, top: TILE.tall * size + thickOf(size) + 1 };
}
/** How high one of the lock's lines is, and how much of that is for what's under its wheels, if it has any: enough to be clear of the wheel on the next line (points). */
export function lineOf(line: readonly Chunk[], size: number) {
  const { top, h } = underOf(size);
  const under = line.some((c) => c.some((b) => b.bit !== undefined)) ? Math.ceil(top + h + 3 - TILE.lead * size) : 0;
  return { h: TILE.lead * size + under, under };
}
/** The lock: how big its letters are, its lines, and how high it is with them. */
export function lockSize(sides: readonly Part[], { width, room, pad, over }: ReturnType<typeof lockSpots>, small: boolean) {
  const inside = width - 2 * pad;
  const tall = (lines: readonly Chunk[][], size: number) => lines.reduce((n, line) => n + lineOf(line, size).h, 0);
  const size = fibSize(sides, inside, room - 2 * pad - over, small ? SIZES.small : SIZES.large, tall);
  const rows = laidOut(sides, inside, size, true);
  return { size, rows, h: tall(rows, size) + 2 * pad + over };
}

/** What a try had on its wheels, on its line under the lock: no more of it than tells it from the others. */
export const triedText = (wheels: readonly Wheel[], at: Try): string => wheels.map((w, i) => bare(shownOn(w, at[i]!)).replace(/^(an?|the) /i, "")).join(" · ");
/** How big that line is, with its lamps at its end. */
export const triedSize = (text: string, width: number): number => lineSize(text, width, 14, 9);
