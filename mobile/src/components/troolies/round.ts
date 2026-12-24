import type { Layout } from "../../lib/troolies/layout";
import type { PlanetId } from "../../lib/troolies/days";
import type { Outcome, Part } from "../../lib/troolies/game";
import type { Story, Trick } from "../../lib/troolies/types";

/** Where on the screen points come up, and how long after (ms): as whatever won them hits. */
export interface Spot {
  x: number;
  y: number;
  after?: number;
}

/** What every kind of stop is given, and tells the game. */
export interface RoundProps<S extends Story> {
  story: S;
  l: Layout;
  still: boolean;
  /** The first time this kind of stop is met: how it's played is shown. */
  hint: boolean;
  /** The last stop of the flight. */
  last: boolean;
  /** The gold star: `hand` while it can go on this answer, `on` once it's there; null where it can't. */
  star: "hand" | "on" | null;
  /** No later stop could have it: it's now or never. */
  lastStar: boolean;
  /** What it adds to a right answer. */
  starPays: number;
  onStar(on: boolean): void;
  /** What a right answer here is multiplied by, 1 to 5: how hot your streak is. */
  heat: number;
  /** The day's planet, when what that one pays more for counts on this flight. */
  planet: PlanetId | null;
  /** It's dark as this stop begins, with all three spheres out or on the dark side of the Moon, and Oo lights the way. */
  dark: boolean;
  /** One of your first flights: what's going on is still explained. */
  early: boolean;
  /** It fooled you on another day, and you haven't won it back. */
  rematch: boolean;
  /** What Oo whispers about it, if it does: whether that's troo, and whether it's having you on. */
  tip: { troo: boolean; bluff: boolean } | null;
  /** The Big One, left partway and picked up again. */
  part: Part | null;
  /**
   * An answer, and what it's worth before the streak: the score, the spheres and the streak follow,
   * and it's kept at once. `off`: for Time Warp, how many years off.
   */
  onAnswer(ok: boolean, worth: number, at: Spot, off?: number): Outcome;
  /** The truth bomb goes off, and The Big One is done. What it adds. */
  onBoom(at: Spot): number;
  /** The whole screen shakes: something hit it. */
  onShake(): void;
  /** A trick met often enough that how it works needn't be told again (unless it fools you). */
  knows(trick: Trick): boolean;
  /** Read, and flying on. */
  onDone(): void;
}

const pick = (list: readonly string[], seed: number) => list[seed % list.length]!;

/** What comes down on the glass once a claim is answered: how you did. */
export function stampOn(ok: boolean, seed: number, golden = false, rematch = false): string {
  if (!ok) return rematch ? "AGAIN?!" : "GOT YOU";
  if (rematch) return "REVENGE";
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
