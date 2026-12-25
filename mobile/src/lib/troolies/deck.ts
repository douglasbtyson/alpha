/**
 * Troolies' stories, ready to play: the built-in ones (deck.json, written and checked for the game),
 * and what your troonooz server has found lately (fresh.ts). No React Native imports, so it is
 * unit-tested.
 */
import raw from "./deck.json";
import type { Boss, Claim, Deck, Guess, Story, Trio, Warp } from "./types";

type Bare<T> = Omit<T, "kind">;
interface RawDeck {
  claims: Bare<Claim>[];
  trios: Bare<Trio>[];
  warps: Bare<Warp>[];
  guesses?: Bare<Guess>[];
  bosses: Bare<Boss>[];
}

/** Each story marked with the kind of stop it makes. */
export function withKinds(d: RawDeck): Deck {
  return {
    claims: d.claims.map((s) => ({ ...s, kind: "claim" as const })),
    trios: d.trios.map((s) => ({ ...s, kind: "trio" as const })),
    warps: d.warps.map((s) => ({ ...s, kind: "warp" as const })),
    guesses: (d.guesses ?? []).map((s) => ({ ...s, kind: "guess" as const })),
    bosses: d.bosses.map((s) => ({ ...s, kind: "boss" as const })),
  };
}

export const BUILT_IN: Deck = withKinds(raw as unknown as RawDeck);

/** Every story in a deck. */
export function storiesOf(deck: Deck): Story[] {
  return [...deck.claims, ...deck.trios, ...deck.warps, ...deck.guesses, ...deck.bosses];
}

const byId = new WeakMap<Deck, Map<string, Story>>();
/** A story by its id, or null. */
export function storyOf(deck: Deck, id: string): Story | null {
  let map = byId.get(deck);
  if (!map) {
    map = new Map(storiesOf(deck).map((s) => [s.id, s]));
    byId.set(deck, map);
  }
  return map.get(id) ?? null;
}
