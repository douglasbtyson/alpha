import type { Layout } from "../../lib/troolies/layout";
import type { Outcome, Part } from "../../lib/troolies/game";
import type { Story } from "../../lib/troolies/types";

/** What every kind of stop is given, and tells the game. */
export interface RoundProps<S extends Story> {
  story: S;
  l: Layout;
  still: boolean;
  /** The first time this kind of stop is met: how it's played is shown. */
  hint: boolean;
  /** The last stop of the flight. */
  last: boolean;
  /** This stop has the golden bubble, worth double. */
  golden: boolean;
  /** The Big One, left partway and picked up again. */
  part: Part | null;
  /**
   * An answer, and what it's worth before the streak: the score, the spheres and the streak follow,
   * and it's kept at once. `at`: where on the screen it happened, for the points to fly from. `off`:
   * for Time Warp, how many years off.
   */
  onAnswer(ok: boolean, worth: number, at: { x: number; y: number }, off?: number): Outcome;
  /** Points on top, with no multiplier. */
  onExtra(points: number, at: { x: number; y: number }): void;
  /** The whole screen shakes: something hit it. */
  onShake(): void;
  /** Read, and flying on. */
  onDone(): void;
}

const pick = (list: readonly string[], seed: number) => list[seed % list.length]!;

/** A warm word on how an answer went: about the lie it was, or the odd truth. Kind when it was missed: it fooled nearly everyone. */
export function wordOn(ok: boolean, troo: boolean, seed: number, golden = false): string {
  if (ok && golden) return pick(["Struck gold.", "Pure gold."], seed);
  if (ok && !troo) return pick(["Lie spotted.", "Sharp eyes.", "Nice try, lie.", "Nothing gets past you.", "Caught it mid-air."], seed);
  if (ok) return pick(["Odd but troo.", "You trusted the right one.", "Truth is weirder.", "Strange, and you knew it.", "Good instincts."], seed);
  if (!troo) return pick(["That one fools most people.", "A good lie looks just like that.", "It got nearly everyone.", "It had us going, too."], seed);
  return pick(["Too odd to be fake.", "Truth is weirder.", "Hard to believe. Still troo.", "Even Oo looked twice."], seed);
}

/** A number for picking a word that stays the same for one story. */
export function seedOfId(id: string): number {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return n;
}
