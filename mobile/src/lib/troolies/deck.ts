/**
 * Troolies' stories, ready to play: the built-in ones (deck.json, written and checked for the game),
 * and what your troonooz server has found lately (fresh.ts). No React Native imports, so it is
 * unit-tested.
 */
import { asBend } from "./bend";
import raw from "./deck.json";
import { withPages, type RawEggs } from "./eggs";
import { asFib } from "./fib";
import { asPost } from "./fishy";
import { asTale, isTwist } from "./tale";
import { asTwisted, isTwisted } from "./twisted";
import type { Boss, Claim, Deck, Guess, Story, Trio, Warp } from "./types";

type Bare<T> = Omit<T, "kind">;
interface RawDeck {
  claims: Bare<Claim>[];
  trios: Bare<Trio>[];
  warps: Bare<Warp>[];
  guesses?: Bare<Guess>[];
  eggs?: RawEggs[];
  bosses: Bare<Boss>[];
}

/** Each story marked with the kind of stop it makes. */
export function withKinds(d: RawDeck): Deck {
  const pages = new Map([d.claims, d.trios, d.warps, d.guesses ?? [], d.bosses].flat().map((s) => [s.id, s.source]));
  return {
    claims: d.claims.map((s) => ({ ...s, kind: "claim" as const })),
    trios: d.trios.map((s) => ({ ...s, kind: "trio" as const })),
    warps: d.warps.map((s) => ({ ...s, kind: "warp" as const })),
    guesses: (d.guesses ?? []).map((s) => ({ ...s, kind: "guess" as const })),
    eggs: (d.eggs ?? []).map((s) => withPages(s, (id) => pages.get(id)!)),
    bosses: d.bosses.map((s) => ({ ...s, kind: "boss" as const })),
  };
}

export const BUILT_IN: Deck = withKinds(raw as unknown as RawDeck);

/** Every story in a deck, once. (A Fix the Fib is a Troo or Lie told another way, `fibsOf`, and so are a Your Turn to Lie, a Smells Fishy, `postsOf`, and a Twisted. A Tall Tale is a Big One, told by Oo.) */
export function storiesOf(deck: Deck): Story[] {
  return [...deck.claims, ...deck.trios, ...deck.warps, ...deck.guesses, ...deck.bosses, ...deck.eggs];
}

/**
 * A Troo or Lie told the other way around: the same story, and the opposite answer. Someone who has met
 * it needs to know the story then, not which button it was. A truth told that way is a lie: one people
 * really tell, with its trick, or else one of the game's own. As it was, when it has no other telling.
 */
export function flipped(s: Claim): Claim {
  if (!s.flip || s.flipped) return s;
  const { trick: _trick, ours: _ours, ...rest } = s;
  const { say, punch = s.punch, trick, sounds = s.sounds } = s.flip;
  return { ...rest, say, punch, troo: !s.troo, ...(sounds === undefined ? {} : { sounds }), ...(!s.troo ? {} : trick ? { trick } : { ours: true }), flipped: s };
}

/** The other punch line of a Troo or Lie's story, told any way at all; and of a Pop the Lie, the joke its lie has as a card in a Rush. (A story from this week's news has none, nor has any other kind.) */
const backOf = (s: Story): string | undefined => (s.kind === "claim" ? s.back : s.kind === "trio" ? s.says.find((x) => x.lie)?.quip : s.kind === "fib" || s.kind === "bend" || s.kind === "fishy" || s.kind === "twisted" ? s.of.back : undefined);

/** A story for somebody who has heard it before: with another punch line, if it has one. */
export function toldAgain<T extends Story>(s: T): T {
  const back = backOf(s);
  return back ? { ...s, punch: back } : s;
}

/** A story's punch lines: its own, the one a Troo or Lie's turned-around telling has where its own wouldn't follow, and the one for when it comes back. */
export const JOKES = ["back", "turned", "own"] as const;
export type Joke = (typeof JOKES)[number];

/** Which of them a telling of it ends on; null for a story that has only one. (Of a Pop the Lie's cards only its lie's has one of the Pop the Lie's own.) */
export function jokeOf(s: Story): Joke | null {
  if (s.kind === "claim" && s.said) return s.troo ? null : "back";
  const back = backOf(s);
  const of = s.kind === "claim" ? (s.flipped ?? s) : s.kind === "fib" || s.kind === "bend" || s.kind === "fishy" || s.kind === "twisted" ? s.of : null;
  if (!of && !back) return null;
  return s.punch === back ? "back" : of?.flip?.punch !== undefined && s.punch === of.flip.punch ? "turned" : "own";
}

/** A claim the way it was first written, whichever way it was told, with the punch line it was told with if that was its other one. */
export const straight = (s: Claim): Claim => (!s.flipped ? s : s.back && s.punch === s.back ? toldAgain(s.flipped) : s.flipped);

/** What people say, or how it really goes, for a claim that was told the other way around: as it was first written. As it was told, when that would be a lie of the game's own. */
export const shownAs = (s: Claim): Claim => (s.flipped?.ours ? s : straight(s));

/**
 * One of a Pop the Lie's three statements by itself, as a Troo or Lie with a joke of its own: a Rush has
 * them, of the ones you've popped. It goes by the Pop the Lie's name, and there's one star for all of it.
 * None from the week's news, which has no such jokes.
 */
export function asSaid(t: Trio, at: number): Claim | null {
  const s = t.says[at];
  if (!s?.quip) return null;
  const { kind: _kind, title: _title, setup: _setup, says: _says, trick, ours, sign: _sign, ...rest } = t;
  return { ...rest, kind: "claim", say: s.alone ?? s.text, troo: !s.lie, ...(s.lie ? { trick, ...(ours ? { ours } : {}) } : {}), punch: s.quip, story: s.note ?? t.story, emoji: s.icon ?? t.emoji, said: { of: t, at } };
}

/** The Big One's second round: the same story, with three other questions. Cracked once, it isn't won by remembering which side the answers were on. */
export const secondRound = (s: Boss): Boss => (s.first || !s.again ? s : { ...s, adds: undefined, ...s.again, first: s });

/** What a telling of a story is kept as: the story's id, with a "~" after it when it was flipped, a "*" when it was a Fix the Fib, a "^" when it was a Your Turn to Lie, a "#" when it was a Smells Fishy, a "+" for a Big One's second round, an "@" for a Tall Tale, with which of its lines were bent (`Twist`), a "%" for a Twisted, with how its wheels stood, and a "=" for one of a Pop the Lie's statements, with which one; and the story's id, from that. */
export const tellingOf = (s: { id: string; kind?: string; flipped?: unknown; first?: unknown; twist?: number; said?: { at: number } }): string => (s.said ? `${s.id}=${s.said.at}` : s.kind === "tale" ? `${s.id}@${s.twist}` : s.kind === "twisted" ? `${s.id}%${s.twist}` : s.kind === "fib" ? `${s.id}*` : s.kind === "bend" ? `${s.id}^` : s.kind === "fishy" ? `${s.id}#` : s.flipped ? `${s.id}~` : s.kind === "boss" && s.first ? `${s.id}+` : s.id);
export const idOf = (telling: string): string => telling.replace(/(?:[~*^#+]|[@%=]\d)$/, "");

/** The story as it was told (`tellingOf`), or null when it's no longer here. */
export function toldAs(telling: string, find: (id: string) => Story | null): Story | null {
  const s = find(idOf(telling));
  if (s?.kind === "boss") {
    const twist = Number(/@(\d)$/.exec(telling)?.[1] ?? NaN);
    return isTwist(twist) ? asTale(s, twist) : telling.endsWith("+") ? secondRound(s) : s;
  }
  if (s?.kind === "trio") return asSaid(s, Number(/=(\d)$/.exec(telling)?.[1] ?? NaN)) ?? s;
  if (s?.kind !== "claim") return s;
  const twist = Number(/%(\d)$/.exec(telling)?.[1] ?? NaN);
  if (isTwisted(twist)) return asTwisted(s, twist);
  return telling.endsWith("~") ? flipped(s) : telling.endsWith("*") ? asFib(s) : telling.endsWith("^") ? asBend(s) : telling.endsWith("#") ? asPost(s) : s;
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
