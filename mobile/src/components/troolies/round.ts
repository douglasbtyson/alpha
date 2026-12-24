import type { Layout } from "../../lib/troolies/layout";
import type { Outcome, Part } from "../../lib/troolies/game";
import type { Story, Trick } from "../../lib/troolies/types";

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
  /** A trick met often enough that how it works needn't be told again (unless it fools you). */
  knows(trick: Trick): boolean;
  /** Read, and flying on. */
  onDone(): void;
}

const pick = (list: readonly string[], seed: number) => list[seed % list.length]!;

/** What comes down on the glass once a claim is answered: how you did. */
export function stampOn(ok: boolean, seed: number, golden = false): string {
  if (!ok) return "GOT YOU";
  return golden ? "PURE GOLD" : pick(["NAILED IT", "GOOD CALL", "GOT IT"], seed);
}

/** What the claim was, said plainly. */
export const truthOf = (troo: boolean) => (troo ? "It’s troo." : "It’s a lie.");

/** And a word on it, when you got it: about the lie it was, or the odd truth. Nothing the game doesn't know, such as how many people it fools. */
export function wordOn(troo: boolean, seed: number): string {
  if (!troo) return pick(["Sharp eyes.", "Nice try, lie.", "Caught it mid-air.", "Nothing gets past you.", "One less out there."], seed);
  return pick(["Odd, and you knew it.", "Truth is weirder.", "Good instincts.", "Strange, but there it is."], seed);
}

/** A number for picking a word that stays the same for one story. */
export function seedOfId(id: string): number {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return n;
}
