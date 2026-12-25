/**
 * The few days of the year with something of their own (docs/troolies.md), besides the line under the
 * title and the one as a flight lands (`DAY_LINES`, taglines.ts; `DAY_LANDINGS`, landings.ts) and what Oo
 * puts on (looks.ts): fireworks, and a landing that starts with a joke. No React Native imports, so it is
 * unit-tested.
 */
import { seeded } from "../stars";

const oneOf = (...days: string[]) => (day: string): boolean => days.includes(day.slice(5));

/** Whether there are fireworks over the title screen and the landing on `day` ("2026-12-31"). */
export const hasFireworks = oneOf("12-31", "01-01", "07-04");
/** Whether the day's flight lands with a joke first (AprilFools.tsx). */
export const isFoolsDay = oneOf("04-01");

/**
 * The fireworks: how many go up before the sky is quiet again, when the first one does, how far apart
 * they are (ms; up to `more` on top), how long one climbs, how high up they burst (shares of the screen's
 * height, from its top), and how far they reach (shares of its width, as if no wider than `widest`).
 */
export const SHOW = { many: 16, first: 900, apart: 800, more: 1200, climbMs: 680, high: [0.1, 0.38], reach: [0.17, 0.3], widest: 460 } as const;

export interface Rocket {
  /** Where along the bottom it goes up from, and where it bursts (points). */
  from: number;
  x: number;
  y: number;
  reach: number;
  /** Which of its `colors` it bursts in. */
  color: number;
  /** How long until the next one (ms). */
  wait: number;
}

/** The `n`th rocket (0 the first), on a screen of `w` by `h`: never twice in a row in the same part of the sky, or the same color. */
export function rocketAt(n: number, w: number, h: number, colors: number): Rocket {
  const rand = seeded(7919 * (n + 1));
  const between = ([a, b]: readonly [number, number]) => a + (b - a) * rand();
  const x = w * (0.12 + 0.76 * ((0.21 + n * 0.382) % 1));
  return { x, from: x + (w / 2 - x) * 0.4, y: h * between(SHOW.high), reach: Math.min(w, SHOW.widest) * between(SHOW.reach), color: (n * 2) % colors, wait: SHOW.apart + rand() * SHOW.more };
}

/** April 1: how long the landing that got nothing right stands, and then how long it owns up (ms). */
export const FOOLS = { readMs: 3000, ownMs: 2600 } as const;
/** What it says first, and then. */
export const foolsSay = (stops: number): string => `0 of ${stops} right. Nobody has ever done that before.`;
export const OWNED_UP = "Your face! Here’s how you really did.";
