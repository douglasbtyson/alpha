/**
 * The 3D math behind Troolies: flying through the stars, the flick toward a portal, the tunnel of
 * years, the globe of My Sky, and things bursting (docs/troolies.md). Everything is drawn flat, moved
 * and scaled (native 3D transforms stop nearby text being drawn on iOS). No React Native imports, so it
 * is unit-tested.
 */
import { seeded } from "../stars";
import { TOPIC_IDS } from "./tricks";
import type { Topic } from "./types";

const TAU = Math.PI * 2;

export const WARP = {
  /** The stars fly past in this many layers, each its own distance away, each with this many stars. */
  shells: 7,
  stars: 34,
  /** How far ahead the farthest layer is, as a share of what brings a star right up to you (0-1). */
  deep: 0.93,
  /** At cruising speed a star takes this long to come from the far distance to past you (ms). */
  cruiseMs: 52_000,
  /** A hop to the next stop: how long, and how many times over the stars go by. */
  hopMs: 1150,
  hop: 1.15,
} as const;

/** How big something is drawn `p` of the way from far away (0) to right up to you (1), coming at a steady speed. */
export function nearness(p: number): number {
  const k = Math.max(0, Math.min(1, p));
  return 1 / (1 - WARP.deep * k);
}

/** Where to sample `nearness` for Animated: closer together as things rush up to you. */
export const NEAR_AT = [0, 0.15, 0.3, 0.42, 0.53, 0.62, 0.7, 0.77, 0.83, 0.88, 0.92, 0.95, 0.975, 1];

/** How visible a layer of stars is `p` of the way: it fades in far away, and out as it passes you. */
export function shellOpacity(p: number): number {
  if (p < 0.2) return Math.max(0, p / 0.2);
  if (p > 0.86) return Math.max(0, (1 - p) / 0.14);
  return 1;
}

export interface WarpStar {
  /** Where it is from the vanishing point: which way (radians), and how far as a share of half the screen's diagonal. */
  angle: number;
  r: number;
  size: number;
  alpha: number;
  /** Which of a few star colors (0-3). */
  tint: number;
}

/** The layers of stars to fly through: always the same ones, spread evenly over the sky. */
export function makeShells(seed = 11): { phase: number; stars: WarpStar[] }[] {
  const rand = seeded(seed);
  return Array.from({ length: WARP.shells }, (_, s) => ({
    phase: s / WARP.shells,
    stars: Array.from({ length: WARP.stars }, (_v, i) => {
      const b = rand() ** 1.6;
      return {
        // Around the circle in even steps, jostled, so no layer has a bald side.
        angle: ((i + rand() * 0.9) / WARP.stars) * TAU + s,
        r: 0.07 + 0.93 * Math.sqrt(rand()),
        size: 1 + b * 1.6,
        alpha: 0.6 + b * 0.4,
        tint: Math.floor(rand() * 4),
      };
    }),
  }));
}

/** The flick that sends the bubble into a portal. */
export const FLICK = {
  /** Where a drag is headed counts this much of its speed (ms of travel). */
  ahead: 170,
  /** It has to be headed at least this far to one side (points). */
  side: 46,
  /** Dragged this far to one side, that side's portal is fully awake (points). */
  lean: 84,
} as const;

/** Which way a drag of (`dx`, `dy`) let go at (`vx`, `vy`) points a millisecond is headed: -1 left, 1 right, 0 neither (it comes back). */
export function flickSide(dx: number, dy: number, vx: number, vy: number): -1 | 0 | 1 {
  const x = dx + vx * FLICK.ahead;
  const y = dy + vy * FLICK.ahead;
  // Dropped back down: changed their mind.
  if (y > 90 && y > Math.abs(x)) return 0;
  if (Math.abs(x) < FLICK.side) return 0;
  return x < 0 ? -1 : 1;
}

/** Whether letting go throws it up, at something overhead: a flick or a drag that way, or just a tap. */
export function flickUp(dx: number, dy: number, _vx: number, vy: number): boolean {
  if (Math.abs(dx) + Math.abs(dy) < 12) return true;
  return dy + vy * FLICK.ahead < -FLICK.side;
}

/** How far a drag leans toward a side (-1 to 1). */
export function leanOf(dx: number): number {
  return Math.max(-1, Math.min(1, dx / FLICK.lean));
}

/** A piece of something bursting. */
export interface Shard {
  /** Where it flies to from the middle, as shares of the burst's reach. */
  x: number;
  y: number;
  /** Its size as a share of the burst's reach, how much longer than wide, and how far it spins (degrees). */
  size: number;
  long: number;
  spin: number;
  /** Which of the burst's colors (0-2). */
  tint: number;
}

export function makeShards(count: number, seed: number): Shard[] {
  const rand = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const a = ((i + rand() * 0.8) / count) * TAU;
    const far = 0.55 + rand() * 0.45;
    return {
      x: Math.cos(a) * far,
      y: Math.sin(a) * far,
      size: 0.035 + rand() * 0.06,
      long: 1 + rand() * 2.2,
      spin: (rand() - 0.5) * 900,
      tint: Math.floor(rand() * 3),
    };
  });
}

/** Time Warp: how the dial and the tunnel move. */
export const DIAL = {
  /** Points of drag for one year, on a dial 30 years wide; wider dials take less. */
  perYear: 11,
  least: 4.2,
  /** The tunnel's rings, and how many years bring one ring to where the next was. */
  rings: 8,
} as const;

/** How many points of drag move the dial one year. */
export function pointsPerYear(from: number, to: number): number {
  const span = Math.max(1, to - from);
  return Math.max(DIAL.least, Math.min(DIAL.perYear, 330 / span));
}

/** The year a drag of `dx` points from `start` gets to: dragging left goes forward in time, as a ruler moves under a needle. */
export function yearAfter(start: number, dx: number, per: number, from: number, to: number): number {
  return Math.max(from, Math.min(to, start - dx / per));
}

/** Where the dial starts: a little off the middle, and never on the answer. */
export function startYear(from: number, to: number, answer: number): number {
  const mid = Math.round((from + to) / 2);
  return mid === answer ? mid + (answer - from > to - answer ? -2 : 2) : mid;
}

/** The labeled years on a dial: every 5, 10 or 20, whichever leaves room. */
export function labeledYears(from: number, to: number): number[] {
  const span = to - from;
  const step = span <= 32 ? 5 : span <= 70 ? 10 : 20;
  const out: number[] = [];
  for (let y = Math.ceil(from / step) * step; y <= to; y += step) out.push(y);
  return out;
}

/** My Sky: the globe of stars. */
export const GLOBE = {
  /** It's seen from a little above (radians). */
  tilt: 0.3,
  /** A turn is sampled at this many places for Animated. */
  steps: 36,
  /** One turn by itself, slowly (ms). */
  turnMs: 90_000,
  /** How far apart a corner's stars are, and how wide a corner may get before they move closer (radians). */
  apart: 0.088,
  wide: 0.43,
} as const;

/** The middle of a topic's corner of the globe (radians around and up): five in a ring above the middle, five in one just under it, as it's seen from above. */
export function cornerOf(topic: Topic): { lon: number; lat: number } {
  const t = Math.max(0, TOPIC_IDS.indexOf(topic));
  return { lon: (t / TOPIC_IDS.length) * TAU, lat: t % 2 === 0 ? 0.7 : -0.06 };
}

/** How far apart the stars are in a corner of `n`. */
export function starsApart(n: number): number {
  return Math.min(GLOBE.apart, GLOBE.wide / Math.sqrt(n + 0.5));
}

/** Where story number `i` of a corner's `n` sits in it, across and up from its middle (radians): a sunflower's spiral, so the stars spread out evenly however many there are. */
export function starSpot(i: number, n: number): { u: number; v: number } {
  const a = i * 2.399963 + 0.8;
  const r = starsApart(n) * Math.sqrt(i + 0.5);
  return { u: Math.cos(a) * r, v: Math.sin(a) * r };
}

/**
 * How a corner of the globe is drawn once it has turned `yaw` radians: a flat patch laid on the sphere,
 * so its stars move as one. Where its middle is (shares of the radius, down is positive), how near it
 * is (1 in front, 0 at the edge, less behind), and the turn, slant and squeeze that lay it flat on the
 * sphere there: flat transforms only.
 */
export function cornerPose(corner: { lon: number; lat: number }, yaw: number): { x: number; y: number; z: number; turn: number; skew: number; sx: number; sy: number } {
  const o = corner.lon + yaw;
  const sinT = Math.sin(GLOBE.tilt);
  const cosT = Math.cos(GLOBE.tilt);
  const cosL = Math.cos(corner.lat);
  const sinL = Math.sin(corner.lat);
  const around = cosL * Math.cos(o);
  // Across the patch and up it, as they look on the screen (down is positive).
  const a = Math.cos(o);
  const b = -Math.sin(o) * sinT;
  const c = sinL * Math.sin(o);
  const d = cosL * cosT + sinL * Math.cos(o) * sinT;
  const sx = Math.hypot(a, b);
  const turn = Math.atan2(b, a);
  const sy = d * Math.cos(turn) - c * Math.sin(turn);
  const m = c * Math.cos(turn) + d * Math.sin(turn);
  return { x: cosL * Math.sin(o), y: -(sinL * cosT - around * sinT), z: sinL * sinT + around * cosT, turn, skew: Math.atan2(m, sy), sx, sy };
}

/** Where one star of a corner is drawn, as shares of the globe's radius. */
export function starAt(corner: { lon: number; lat: number }, spot: { u: number; v: number }, yaw: number): { x: number; y: number; z: number } {
  const p = cornerPose(corner, yaw);
  const px = spot.u * p.sx;
  const py = -spot.v * p.sy;
  // Slant, then turn: as the transforms do it.
  const kx = px + Math.tan(p.skew) * py;
  return { x: p.x + kx * Math.cos(p.turn) - py * Math.sin(p.turn), y: p.y + kx * Math.sin(p.turn) + py * Math.cos(p.turn), z: p.z };
}

/** A value for each step of a full turn, for an Animated interpolation of the turn (0-1). */
export function overTurn(fn: (yaw: number) => number): { inputRange: number[]; outputRange: number[] } {
  const inputRange = Array.from({ length: GLOBE.steps + 1 }, (_, i) => i / GLOBE.steps);
  return { inputRange, outputRange: inputRange.map((t) => fn(t * TAU)) };
}

/** The star nearest a tap at (`x`, `y`) shares of the radius from the middle, within `reach`, only among those in front. */
export function starNear<T extends { corner: { lon: number; lat: number }; spot: { u: number; v: number } }>(stars: readonly T[], x: number, y: number, yaw: number, reach: number): T | null {
  let best: T | null = null;
  let near = reach;
  for (const s of stars) {
    const p = starAt(s.corner, s.spot, yaw);
    if (p.z < 0.12) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < near) {
      near = d;
      best = s;
    }
  }
  return best;
}

/** The turn (in turns, near `from`) that brings a corner around to the front, the short way. */
export function turnToFront(corner: { lon: number }, from: number): number {
  const want = -corner.lon / TAU;
  return want + Math.round(from - want);
}

/** The lines of a constellation: each lit star joined to the nearest one lit before it. */
export function constellation(spots: readonly { u: number; v: number }[]): { a: number; b: number }[] {
  return spots.flatMap((s, i) => {
    let best = -1;
    let near = Infinity;
    for (let j = 0; j < i; j++) {
      const d = Math.hypot(spots[j]!.u - s.u, spots[j]!.v - s.v);
      if (d < near) {
        near = d;
        best = j;
      }
    }
    return best < 0 ? [] : [{ a: best, b: i }];
  });
}

/** A number rolling from `a` to `b`, for a score counting up. */
export function rolled(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return Math.round(a + (b - a) * (1 - (1 - k) ** 3));
}

/**
 * Something that happens over and over, started `phase` (0-1) of the way in, for one shared value going
 * around from 0 to 1: `values` are where it is at each of `at` (0 to 1, in order). What Animated needs to
 * draw many things, each at its own moment, from one value.
 */
export function outOfStep(phase: number, at: readonly number[], values: readonly number[]): { inputRange: number[]; outputRange: number[] } {
  const p = ((phase % 1) + 1) % 1;
  const along = (u: number) => {
    let i = 0;
    while (i < at.length - 2 && u > at[i + 1]!) i++;
    const [a, b] = [at[i]!, at[i + 1]!];
    return values[i]! + ((values[i + 1]! - values[i]!) * (u - a)) / (b - a || 1);
  };
  const eps = 1e-4;
  const seam = 1 - p;
  const points: [number, number][] = [[0, along(p)]];
  for (const [i, u] of at.entries()) {
    const t = u - p;
    if (t > eps && t < seam - 2 * eps) points.push([t, values[i]!]);
  }
  // From its end straight to its start again.
  if (p > 2 * eps) {
    points.push([seam - eps, values.at(-1)!], [seam, values[0]!]);
    for (const [i, u] of at.entries()) {
      const t = u + seam;
      if (t > seam + eps && t < 1 - eps) points.push([t, values[i]!]);
    }
    points.push([1, along(p)]);
  } else points.push([1, values.at(-1)!]);
  return { inputRange: points.map(([t]) => t), outputRange: points.map(([, v]) => v) };
}
