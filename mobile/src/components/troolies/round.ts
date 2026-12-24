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
  /** What it adds to a right answer, and what it added at the Troo or Lie before. */
  starPays: number;
  starWas: number;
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

/** A number that stays the same for one story: how its confetti flies. */
export function seedOfId(id: string): number {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return n;
}
