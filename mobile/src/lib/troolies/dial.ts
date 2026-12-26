/**
 * An arrow at the end of a dial, held down: the dial sets off at a walk and gathers speed, so a short hold
 * goes a little way and a long one crosses all of it. A tap is still one step. No React Native imports,
 * so it is unit-tested.
 */
export const HELD = {
  /** How long a finger rests on an arrow before the dial runs on by itself (ms). A finger that's only slow to lift is still a tap, one step. */
  after: 380,
  /** From one end of a dial to the other, held all the way (ms). */
  across: 3000,
  /** How much of its average speed it sets off at. */
  walk: 0.28,
  /** As the finger lifts it carries on a little: for this long, at the speed it had (ms). */
  carry: 80,
} as const;

/** How far it has gone after running for `ms`, on a dial `long` from end to end. */
export function goneAfter(ms: number, long: number): number {
  const t = Math.min(ms, HELD.across) / HELD.across;
  return long * (HELD.walk * t + (1 - HELD.walk) * t * t);
}

/** How long it takes to the end of the dial (ms), when `left` of all its `long` is still to go: it sets off the same way however near that is. */
export function heldMs(left: number, long: number): number {
  const [a, b] = [1 - HELD.walk, HELD.walk];
  return Math.max(1, (HELD.across * (Math.sqrt(b * b + (4 * a * Math.max(0, left)) / long) - b)) / (2 * a));
}

/** How far it carries on once the finger lifts, held for `ms`. */
export function carriedOn(ms: number, long: number): number {
  const t = Math.min(ms, HELD.across) / HELD.across;
  return ((long * (HELD.walk + 2 * (1 - HELD.walk) * t)) / HELD.across) * HELD.carry;
}
