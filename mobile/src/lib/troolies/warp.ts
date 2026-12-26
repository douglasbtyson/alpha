/**
 * Time Warp's two shots, and what flies past on the way (docs/troolies.md): a first year that's out only
 * gets you told which way the real one is, and then there's one more. What a year is worth, and how near
 * counts, is with the rest of the scoring (game.ts). No React Native imports, so it is unit-tested.
 */
import type { Shot } from "./ballpark";
import { SCORE, warpClose, warpReach } from "./game";
import type { Warp } from "./types";

type Dial = Pick<Warp, "from" | "to" | "year">;

const within = (w: Pick<Warp, "from" | "to">, year: number): number => Math.max(w.from, Math.min(w.to, Math.round(year)));

/** What's called out after a first year that's out: whether the real one is later, and whether it's a long way (past where a year is worth anything). */
export function warpCall(said: number, w: Dial): { later: boolean; way: boolean } {
  return { later: said < w.year, way: Math.abs(said - w.year) > (w.to - w.from) * SCORE.warpFar };
}

/** The years still open: all of them, or once a first one (`missed`) is out, what's past the stretch that one ruled out. */
export function yearsOpen(w: Dial, missed: number | null): [number, number] {
  if (missed === null) return [w.from, w.to];
  const past = warpReach(w.to - w.from) + 1;
  return missed < w.year ? [within(w, missed + past), w.to] : [w.from, within(w, missed - past)];
}

/** Where a finger may take the dial: over what's open, and back to a first year that's out, which is where that one leaves it. */
export function yearsFree(w: Dial, missed: number | null): [number, number] {
  const [lo, hi] = yearsOpen(w, missed);
  return missed === null ? [lo, hi] : [Math.min(lo, missed), Math.max(hi, missed)];
}

/** Whether a year is on what a first one ruled out: there's nothing to lock in there. */
export function yearShut(w: Dial, missed: number | null, year: number): boolean {
  const [lo, hi] = yearsOpen(w, missed);
  return Math.round(year) < lo || Math.round(year) > hi;
}

/** Where one that was left partway picks up again, by the years that were `locked` in: the first one, if it was out, and the one that settled it, if one did (the dial was already running on to the real one). */
export function warpLeft(locked: readonly number[], w: Dial): { missed: number | null; settled: number | null } {
  const [first, second] = locked.map((y) => within(w, y));
  if (first === undefined) return { missed: null, settled: null };
  return warpClose(first - w.year, w.to - w.from) ? { missed: null, settled: first } : { missed: first, settled: second ?? null };
}

/** Which of the two shots is next, or is the one that settled it. */
export const warpShot = (missed: number | null): Shot => (missed === null ? 1 : 2);

/**
 * What everybody had, or talked about, around a year: they come out of the tunnel as the years go by, so
 * that spinning through them feels like going somewhere, and somebody with no idea has something to go
 * by. Only a picture, never a word, and nothing on the card is about them. (Franklin's kite, the first
 * hot-air balloons, Beethoven's Fifth, railways, photographs, the Gold Rush, the Pony Express, the
 * telephone, the Statue of Liberty, the first Ferris wheel, the Wright brothers, the Model T, jazz, radio,
 * Superman, flying saucers, a TV in every home, the Beatles, the Moon, disco, arcades, VHS, pagers, CDs,
 * the iPod, the iPhone, selfies, the year of the toilet paper, chatbots.)
 */
export const ERAS: readonly (readonly [year: number, emoji: string])[] = [
  [1752, "🪁"],
  [1783, "🎈"],
  [1808, "🎼"],
  [1830, "🚂"],
  [1839, "📷"],
  [1849, "⛏️"],
  [1860, "🐎"],
  [1876, "☎️"],
  [1886, "🗽"],
  [1893, "🎡"],
  [1903, "✈️"],
  [1908, "🚗"],
  [1925, "🎷"],
  [1933, "📻"],
  [1938, "🦸"],
  [1947, "🛸"],
  [1955, "📺"],
  [1964, "🎸"],
  [1969, "🧑‍🚀"],
  [1977, "🪩"],
  [1981, "👾"],
  [1986, "📼"],
  [1993, "📟"],
  [1998, "💿"],
  [2001, "🎧"],
  [2007, "📱"],
  [2013, "🤳"],
  [2020, "🧻"],
  [2023, "🤖"],
];

export const ERA = {
  /** No two come closer together than this share of the dial. */
  apart: 0.09,
  /** How far along the tunnel one is in its own year (0 far away, 1 right up to you). */
  own: 0.72,
  /** They ride on the tunnel's wall: how far from its middle, and how large, at the far end (points). */
  wall: 37,
  size: 11.5,
  /** Which way each goes past, in turn (degrees; up is minus): over and under the year, never through it. */
  ways: [-56, 124, -121, 60],
} as const;

export interface Era {
  year: number;
  emoji: string;
  /** Which way it goes past (radians). */
  way: number;
}

/** The ones that fly past on a story's dial: never its own emoji, nor one that belongs to how it went. */
export function erasOn(w: Pick<Warp, "from" | "to" | "emoji" | "props">): Era[] {
  const own = new Set([w.emoji, ...(w.props ?? [])]);
  const out: Era[] = [];
  for (const [year, emoji] of ERAS) {
    if (year < w.from || year > w.to || own.has(emoji)) continue;
    const last = out[out.length - 1];
    if (last && year - last.year < (w.to - w.from) * ERA.apart) continue;
    out.push({ year, emoji, way: (ERA.ways[out.length % ERA.ways.length]! * Math.PI) / 180 });
  }
  return out;
}
