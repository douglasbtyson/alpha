/**
 * Fix the Fib (docs/troolies.md): one sentence, all of it true but for one bit, which is a lie. Its bits
 * are glass tiles among the words, and you tap the one that's bent. A first tap on a true one only says
 * so, and then there's one more. The sentences are written in deck.json, each on the Troo or Lie whose
 * story it tells; how they're read, laid out in lines, and what they pay. No React Native imports, so it
 * is unit-tested.
 */
import { lineWidth } from "./layout";
import type { Claim, Deck, Fib, Part } from "./types";

/** A sentence as it's written, in its pieces: "[a true bit]", "[what's said|what's so]", and the words between. */
export function partsOf(say: string): Part[] {
  return say
    .split(/(\[[^\]]*\])/)
    .filter(Boolean)
    .map((t) => {
      if (!t.startsWith("[")) return { text: t };
      const [said, so] = t.slice(1, -1).split("|");
      return so === undefined ? { text: said!, bit: true } : { text: so, bit: true, fib: said! };
    });
}

/** The sentence as it really goes, and with the fib in it. */
export const mended = (parts: readonly Part[]): string => parts.map((p) => p.text).join("");
export const bent = (parts: readonly Part[]): string => parts.map((p) => p.fib ?? p.text).join("");

/** The bent bit: what's said, and what's so. */
export function fibIn(parts: readonly Part[]): { said: string; so: string } {
  const p = parts.find((x) => x.fib !== undefined)!;
  return { said: p.fib!, so: p.text };
}

/** Which bit a first tap that was kept (`Run.locked`: the sentence's pieces counted from 1) hit, when that was a true one; null when there's been none. */
export function firstTap(parts: readonly Part[], kept: number | undefined): number | null {
  const p = kept === undefined ? undefined : parts[kept - 1];
  return p?.bit && p.fib === undefined ? kept! - 1 : null;
}

/** A Troo or Lie's story as a Fix the Fib, or null when it has none. */
export function asFib(s: Claim): Fib | null {
  if (!s.fib) return null;
  const { say: _say, troo: _troo, trick: _trick, ours: _ours, year: _year, sounds: _sounds, fun: _fun, flip: _flip, flipped: _flipped, fib, ...told } = s;
  const parts = partsOf(fib.say);
  return { ...told, kind: "fib", say: mended(parts), parts, punch: fib.punch ?? s.punch, of: s.flipped ?? s };
}

const made = new WeakMap<Deck, readonly Fib[]>();
/** Every story of a deck that can be told as a Fix the Fib, told that way. */
export function fibsOf(deck: Deck): readonly Fib[] {
  let all = made.get(deck);
  if (!all) {
    all = deck.claims.map(asFib).filter((s): s is Fib => s !== null);
    made.set(deck, all);
  }
  return all;
}

// How it's laid out: our own lines, so a tile is never cut in two by the edge of the screen.

/** Words with nothing between them, so they stay together: a tile and the comma after it. `bit`: which of the sentence's pieces it's a tile of. `em`: how wide its words are, where that's set. `split`: the tile goes on from the line before, or on to the next. */
export interface Bite {
  text: string;
  bit?: number;
  em?: number;
  split?: "start" | "middle" | "end";
}
export type Chunk = readonly Bite[];

/** A tile: the room at its sides and over and under its words, and between two lines (shares of the letters' size). */
export const TILE = { pad: 0.36, tall: 1.58, lead: 1.98, space: 0.29 } as const;

const wide = (c: Chunk) => c.reduce((n, b) => n + (b.em ?? lineWidth(b.text)) + (b.bit === undefined ? 0 : 2 * TILE.pad), 0);

/** A sentence in chunks, for lines `room` wide (in shares of the letters' size): only a tile that doesn't fit on a line by itself is split, at a space. */
export function chunksOf(parts: readonly Part[], room: number, fixed: boolean): Chunk[] {
  const out: Bite[][] = [];
  let open = false;
  const put = (b: Bite, joined: boolean) => {
    if (joined && out.length) out[out.length - 1]!.push(b);
    else out.push([b]);
  };
  parts.forEach((p, i) => {
    if (p.bit) {
      const text = fixed ? p.text : (p.fib ?? p.text);
      const tiles = (p.em ?? lineWidth(text)) + 2 * TILE.pad <= room ? [text] : halved(text);
      tiles.forEach((t, k) => put({ text: t, bit: i, ...(tiles.length === 1 ? (p.em === undefined ? {} : { em: p.em }) : { split: k === 0 ? ("start" as const) : ("end" as const) }) }, open && k === 0));
      open = true;
      return;
    }
    p.text.split(" ").forEach((word, k) => {
      if (k > 0) open = false;
      if (!word) return;
      put({ text: word }, open);
      open = true;
    });
  });
  return out;
}

/** A long tile in two, at the space nearest its middle. */
function halved(text: string): string[] {
  const at = [...text.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  return at === undefined ? [text] : [text.slice(0, at), text.slice(at + 1)];
}

/** The chunks in lines `room` wide: as few as it takes, and of those ways the one with the evenest lines, since they're centered. */
export function linesOf(chunks: readonly Chunk[], room: number): Chunk[][] {
  const w = chunks.map(wide);
  const n = chunks.length;
  // best[i]: the fewest lines the chunks from i on take, then how uneven they are, and where the first of them ends.
  const best: { lines: number; rag: number; to: number }[] = Array.from({ length: n + 1 }, () => ({ lines: Infinity, rag: 0, to: n }));
  best[n] = { lines: 0, rag: 0, to: n };
  for (let i = n - 1; i >= 0; i--) {
    let used = 0;
    for (let k = i; k < n; k++) {
      used += w[k]! + (k > i ? TILE.space : 0);
      if (used > room && k > i) break;
      const rest = best[k + 1]!;
      const lines = rest.lines + 1;
      const rag = rest.rag + (room - used) ** 2;
      if (lines < best[i]!.lines || (lines === best[i]!.lines && rag < best[i]!.rag)) best[i] = { lines, rag, to: k + 1 };
    }
  }
  const out: Chunk[][] = [];
  for (let i = 0; i < n; i = best[i]!.to) out.push(chunks.slice(i, best[i]!.to));
  return out;
}

/** The sentence in its lines, bent or mended, at a size. */
export const laidOut = (parts: readonly Part[], width: number, size: number, fixed: boolean): Chunk[][] => linesOf(chunksOf(parts, width / size, fixed), width / size);

/** A sentence as wide as it gets while its tiles are turned over: an "a" before one of them may turn into an "an". Its size goes by this, as its lines do (`heldStill`): sized without it, it could take a line more than there's room for. */
export const atWidest = (long: readonly Part[]): Part[] => long.map((p, i) => (!p.bit && long[i + 1]?.bit ? { ...p, text: p.text.replace(/\b(a)n? $/i, "$1n ") } : p));

/**
 * A sentence whose tiles are turned over while there's a finger on them (`now`: with what's on them at
 * the moment). Which words share a line goes by the widest thing each tile may hold (`long`, the same
 * sentence with those widths), so that never changes; and each tile is drawn only as wide as what's on it.
 * Its line stays centered, so the tile stays right where the finger is. (A tile that has to be cut in two
 * for the widest thing on it is laid out by what's on it now.)
 */
export function heldStill(now: readonly Part[], long: readonly Part[], width: number, size: number): Chunk[][] {
  const lines = laidOut(atWidest(long), width, size, true);
  if (lines.flat(2).some((b) => b.split)) return laidOut(now, width, size, false);
  const chunks = chunksOf(now, Infinity, false);
  let at = 0;
  return lines.map((line) => chunks.slice(at, (at += line.length)));
}

/** How wide a line of chunks is, in shares of the letters' size. */
const lineOf = (line: readonly Chunk[]) => line.reduce((n, c) => n + wide(c), (line.length - 1) * TILE.space);

/** Letters this much smaller are worth it to do without a line that looks left over (this little of its room taken), without one more line than reads in a glance, and without a tile cut in two, which looks like two of them. */
const WORTH = { leftOver: 0.36, short: 0.1, lines: 4, line: 0.13, cut: 0.12 };

/**
 * The size of the sentence's letters, one of `sizes` (the largest first): the same bent and mended, and
 * fitting a box both ways. The largest that fits, or one a little smaller when that takes fewer lines,
 * leaves no word or two on a line of their own, or keeps every tile in one piece. `tall`: how high its
 * lines are at a size, when there's more to them than their letters.
 */
export function fibSize(parts: readonly Part[], width: number, height: number, sizes: readonly number[], tall: (lines: readonly Chunk[][], size: number) => number = (lines, size) => lines.length * TILE.lead * size): number {
  let best = { size: sizes[sizes.length - 1]!, worth: 0 };
  for (const size of sizes) {
    const both = [false, true].map((fixed) => laidOut(parts, width, size, fixed));
    if (!both.every((lines) => tall(lines, size) <= height && lines.every((line) => lineOf(line) * size <= width))) continue;
    const short = Math.max(...both.map((lines) => lines.filter((line) => lineOf(line) * size < WORTH.leftOver * width).length));
    const extra = Math.max(0, ...both.map((lines) => lines.length - WORTH.lines));
    const cut = both.some((lines) => lines.flat(2).some((b) => b.split));
    const worth = size * (1 - WORTH.short * short) * (1 - WORTH.line) ** extra * (cut ? 1 - WORTH.cut : 1);
    if (worth > best.worth) best = { size, worth };
  }
  return best.size;
}
