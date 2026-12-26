/**
 * Your Turn to Lie (docs/troolies.md): Lie-day's own stop. Oo has told you nothing but lies all flight,
 * and now it's told one: a sentence, all of it true, with three bits that can each be bent, and one lie
 * to slip past Oo. It half remembers the story. The odd part it never forgets, and has a comeback for;
 * the dull one, where it was, or when, or how many, it doesn't notice, and swears it was there. That's
 * how a real fake gets by, too: a true story, with a dull bit changed. The sentences are the ones of Fix
 * the Fib, each with its lies in deck.json. No React Native imports, so it is unit-tested.
 */
import { lineWidth } from "./layout";
import type { Bend, Claim, Part, Slip } from "./types";

/** What nobody checks, and what gets by that way outside of the game. */
export const SLIPS: Readonly<Record<Slip, { nobody: string; how: string }>> = {
  map: { nobody: "Nobody checks the map.", how: "That’s how an old photo gets a new city." },
  date: { nobody: "Nobody checks the date.", how: "That’s how old news comes back as new." },
  number: { nobody: "Nobody checks the number.", how: "That’s how a dozen turns into a hundred." },
  price: { nobody: "Nobody checks the price.", how: "That’s how a big number gets even bigger." },
  name: { nobody: "Nobody checks the name.", how: "That’s how a quote ends up being Einstein’s." },
  detail: { nobody: "Nobody checks the small stuff.", how: "That’s where a good fake hides its lie." },
};

/** What Oo goes by, in its own words, whether your lie got past it or not. */
export const howItWorks = (slip: Slip): string => `“I only ever check the weird part. So do people. ${SLIPS[slip].how}”`;

/**
 * A sentence as it's written, in its pieces: "[a lie|what's so|what Oo says to it]", and the words
 * between. What gets by has what nobody checks, and a colon, before what Oo says. And each has a
 * fourth thing: on the others that's a lie to a person, who isn't fooled by a joke, for Pass the Lie;
 * and on what gets by one more thing it might have been, for when the story is a Twisted. A fifth
 * is what Oo says then, where the third would give away something that's still to be found out. `same`:
 * for each bit in turn, what else it could be called.
 */
export function bendsOf(say: string, same: readonly (readonly string[])[] = []): Part[] {
  let nth = 0;
  return say
    .split(/(\[[^\]]*\])/)
    .filter(Boolean)
    .map((t) => {
      if (!t.startsWith("[")) return { text: t };
      const [fib = "", text = "", said = "", more, mum] = t.slice(1, -1).split("|");
      const [, slip, line] = /^([a-z]+): (.*)$/.exec(said) ?? [];
      const also = same[nth++];
      return { text, bit: true, fib, oo: line ?? said, ...(slip ? { slip: slip as Slip } : {}), ...(more ? (slip ? { other: more } : { plain: more }) : {}), ...(mum ? { mum } : {}), ...(also?.length ? { same: also } : {}) };
    });
}

/** A Troo or Lie's story as a Your Turn to Lie, or null when it has none: by the sentence of the Fix the Fib it also is, or by one written for Pass the Lie. */
export function asBend(s: Claim): Bend | null {
  const { say: _say, troo: _troo, trick: _trick, ours: _ours, year: _year, sounds: _sounds, fun: _fun, flip: _flip, flipped: _flipped, fib, bend, ...told } = s;
  const how = fib?.bend ? { ...fib, say: fib.bend } : bend;
  if (!how) return null;
  const parts = bendsOf(how.say, how.same);
  return { ...told, kind: "bend", say: parts.map((p) => p.text).join(""), parts, punch: how.punch ?? s.punch, of: s.flipped ?? s };
}
/** Whether it has one. */
export const hasBend = (s: Claim): boolean => Boolean(s.fib?.bend || s.bend);

/** Where in the sentence the bit is that gets by. */
export const slipOf = (parts: readonly Part[]): number => parts.findIndex((p) => p.slip);

/** The sentence with one bit bent, for its answer card; or none. */
export const bentAt = (parts: readonly Part[], bit: number | null): Part[] => parts.map((p, i) => (p.bit ? { text: p.text, bit: true, ...(i === bit ? { fib: p.fib! } : {}) } : p));

/** A lie longer than what's so is set in smaller letters, down to this share of the sentence's: a tile much too wide for its word says that there's something behind it. */
const LEAST = 0.7;
export const lieSize = (p: Part): number => Math.max(LEAST, Math.min(1, lineWidth(p.text) / lineWidth(p.fib!)));

/** The sentence as it's laid out: each tile as wide as the wider of its two sides, so nothing moves when one turns over. */
export const widest = (parts: readonly Part[]): Part[] => parts.map((p) => (p.bit ? { text: p.text, bit: true, em: Math.max(lineWidth(p.text), lineWidth(p.fib!) * lieSize(p)) } : p));

/** A lie as Oo says it back, in capitals (but for "the 1890s"): "PANTS?" when it's having none of it, "SAN DIEGO." when it is. */
export const echoed = (lie: string, by: boolean): string => `${bare(lie).toUpperCase().replace(/(\d)S\b/g, "$1s")}${by ? "." : "?"}`;

/** A lie without the quotes or the period it may come in. */
export const bare = (lie: string): string => lie.replace(/^“|[.”]+$/g, "");

/** The lies Oo never got to hear, the one with the shortest word in front of it first: they're folded away under that word. What it says to those is often the best of it. */
export const unheard = (parts: readonly Part[], heard: readonly (number | null)[]): Part[] => parts.filter((p, i) => p.bit && !heard.includes(i)).sort((a, b) => a.text.length - b.text.length);

/** What they're folded away under: "What if you’d bent “hats”?" when Oo bought another (by the word as it stood: the lie behind it may never have been seen), or, when it caught both, the one it wouldn't have. */
export const foldedUnder = (untold: readonly Part[], ok: boolean): string => (ok && untold[0] ? `What if you’d bent “${bare(untold[0].text)}”?` : "What would’ve worked");

/**
 * What was told so far (`Run.locked`: the sentence's pieces, counted from 1): the lie Oo caught, if it
 * did, and the one it was still listening to when the stop was left, which can't be taken back. A lie
 * that's caught is kept twice: as it's told, and once Oo has had its say about it. Left before that,
 * it's told again.
 */
export function toldSoFar(parts: readonly Part[], locked: readonly number[]): { caught: number | null; telling: number | null } {
  const [first = null, ...then] = locked.map((n) => n - 1).filter((i) => parts[i]?.bit);
  return first === null || first === slipOf(parts) || !then.length ? { caught: null, telling: first } : { caught: first, telling: then.find((i) => i !== first) ?? null };
}
