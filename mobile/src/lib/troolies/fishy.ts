/**
 * Smells Fishy (docs/troolies.md): a post that spreads something people really pass along, made up by
 * the game, with three bits in it that give it away. You tap them. A bit that's fine only says so, and
 * the post spreads; three of those, and it's everywhere. The posts are in posts.json, each by the Troo
 * or Lie whose story it tells. No React Native imports, so it is unit-tested.
 */
import { commas } from "./ballpark";
import raw from "./posts.json";
import type { Bit, Claim, Deck, Drawn, Fishy, Post } from "./types";

export const POSTS = raw as unknown as Readonly<Record<string, Post>>;

/** How many bits give a post away, and how many wrong taps it takes for it to be everywhere. */
export const FISH = 3;
export const WRONG = 3;

/** A Troo or Lie's story as a Smells Fishy, or null when nobody has made it a post. */
export function asPost(s: Claim): Fishy | null {
  const of = s.flipped ?? s;
  const post = of.troo ? undefined : POSTS[of.id];
  if (!post) return null;
  const { kind: _kind, troo: _troo, ours: _ours, year: _year, sounds: _sounds, fun: _fun, flip: _flip, fib: _fib, ...told } = of;
  return { ...told, kind: "fishy", post, of };
}

const made = new WeakMap<Deck, readonly Fishy[]>();
/** Every story of a deck that can be told as a Smells Fishy, told that way, in the order of posts.json. */
export function postsOf(deck: Deck): readonly Fishy[] {
  let all = made.get(deck);
  if (!all) {
    const by = new Map(deck.claims.map((s) => [s.id, s]));
    all = Object.keys(POSTS)
      .map((id) => by.get(id))
      .map((s) => (s ? asPost(s) : null))
      .filter((s): s is Fishy => s !== null);
    made.set(deck, all);
  }
  return all;
}

/** Where the bits of a post are in the list of them (`bitsOf`): these first, then what's in its picture, and what's under it last. */
export const AT = { who: 0, when: 1, open: 2, push: 3, drawn: 4 } as const;

/** Everything on a post that can be tapped, but for the rumor itself. */
export const bitsOf = (p: Post): readonly (Bit | Drawn)[] => [p.who, p.when, p.open, p.push, ...p.drawn, (p.link ?? p.reply)!];

/** What VoiceOver calls the account, or something in the picture: all there is to see of it, and not what's fishy about it. (The `~` in a handle isn't read.) */
export function aloud(b: Post["who"] | Drawn): string {
  if ("at" in b) return `${b.text}, ${b.at.replace(/~/g, " ")}`;
  const it = b.aloud ?? b.is;
  return it[0]!.toUpperCase() + it.slice(1);
}

/** What the rumor is about, in the picture: a tap on it costs nothing. */
export const isFree = (b: Bit | Drawn): boolean => "free" in b && b.free === true;

/** How it stands after these taps (places in `bitsOf`), one after another: the fishy bits caught, the ones that were fine, and whether it's over. */
export interface Haul {
  caught: readonly number[];
  wrong: readonly number[];
  over: "caught" | "away" | null;
}
export function haulOf(p: Post, taps: readonly number[]): Haul {
  const bits = bitsOf(p);
  const caught: number[] = [];
  const wrong: number[] = [];
  for (const i of taps) {
    const b = bits[i];
    if (!b || isFree(b) || caught.includes(i) || wrong.includes(i)) continue;
    if (caught.length === FISH || wrong.length === WRONG) break;
    (b.fishy ? caught : wrong).push(i);
  }
  return { caught, wrong, over: caught.length === FISH ? "caught" : wrong.length === WRONG ? "away" : null };
}

/** How that's said: "1,204", "2.1 million". */
export const sharesText = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "")} million` : commas(n));

/** The places of the bits that give it away. */
export const fishyOnes = (p: Post): number[] => bitsOf(p).flatMap((b, i) => (b.fishy ? [i] : []));

/** How many times it has been shared, after so many wrong taps. */
export function sharedBy(id: string, wrong: number): number {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return (811 + (n % 887)) * ([1, 37, 1409, 52361][wrong] ?? 1);
}

/** What a bit is called when it's told about on its own: its words, its emoji, or what it is. */
export function namedAs(b: Bit | Drawn): string {
  if ("at" in b) return `“${b.text}, ${(b as Post["who"]).at}”`;
  if ("is" in b) return b.as && ["ghost", "hand", "shadow"].includes(b.as) ? b.is[0]!.toUpperCase() + b.is.slice(1) : b.as ? `“${b.text}”` : b.text;
  return `“${b.text}”`;
}

/** The emoji in a text, one by one: what's joined to the one before it stays with it. */
export function emojiIn(text: string): string[] {
  const out: string[] = [];
  for (const c of text) {
    const last = out[out.length - 1];
    if (last !== undefined && (c === "\u200d" || c === "\ufe0f" || last.endsWith("\u200d"))) out[out.length - 1] = last + c;
    else out.push(c);
  }
  return out;
}
