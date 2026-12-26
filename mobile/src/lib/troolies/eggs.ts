/**
 * Chicken or Egg (docs/troolies.md): two things, each in a glass egg, and you tap the one that came
 * first. Then both shake, and the older one hatches first. Every year in it is told by another of the
 * game's stories (`Thing.of`), and so is the page that settles it, so nothing here needs a source of its
 * own. No React Native imports, so it is unit-tested.
 */
import { linesAt, lineWidth, type Layout } from "./layout";
import { unstranded } from "./quotes";
import type { Eggs, Source, Thing } from "./types";

/** A pair as the deck has it: its two things, the older one first, without what they bring along. */
export type RawEggs = Omit<Eggs, "kind" | "emoji" | "say" | "source" | "first" | "then"> & { first: Omit<Thing, "source">; then: Omit<Thing, "source"> };

/** A pair as the game has it: pictured by the older of its two, and settled by the pages of the stories its years come from. */
export function withPages(s: RawEggs, pageOf: (id: string) => Source): Eggs {
  const [first, then] = [s.first, s.then].map((t) => ({ ...t, source: pageOf(t.of) })) as [Thing, Thing];
  const [a, b] = sidesOf({ id: s.id, first, then });
  return { ...s, kind: "eggs", say: `Which came first: ${a.name} or ${b.name}?`, first, then, emoji: first.emoji, props: [then.emoji, ...(s.props ?? [])], source: first.source };
}

/** Which one is on the left and which is on the right: by the pair's name, so it's the same for everyone, and about as often the one as the other. */
export function sidesOf({ id, first, then }: Pick<Eggs, "id" | "first" | "then">): [Thing, Thing] {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return (n >> 3) % 2 ? [first, then] : [then, first];
}

/** The years between the two. */
export const gapOf = (s: Pick<Eggs, "first" | "then">): number => s.then.year - s.first.year;

/** With a capital at its start, for a name on its own. */
export const capital = (text: string): string => text.replace(/^([“‘]?)([a-z])/, (_m, q: string, c: string) => q + c.toUpperCase());

/** The names' letters, from the largest down (points), and how far apart their lines are. */
const LETTERS = { small: [16.5, 16, 15.5, 15, 14.5, 14, 13.5, 13], large: [19, 18.5, 18, 17.5, 17, 16.5, 16, 15.5, 15, 14.5] };
export const LEAD = 1.27;

/** How wide the plates are on a phone, what lies between them, and how far in from their edges a name starts (points). */
export function platesOn(l: Pick<Layout, "cw" | "small">): { between: number; wide: number; pad: number } {
  const between = l.small ? 12 : 16;
  return { between, wide: (l.cw - (l.small ? 28 : 36) - between) / 2, pad: l.small ? 9 : 11 };
}

/**
 * Both names as they go on the plates, and the largest letters that fit both: no line of one ends in the
 * middle of a word, and its last word isn't alone on a line, unless the last two together would be wider
 * than the plate. `tall`: how high the taller one stands.
 */
export function onPlates(names: readonly string[], l: Pick<Layout, "cw" | "small">): { texts: string[]; size: number; tall: number } {
  const { wide, pad } = platesOn(l);
  const width = wide - 2 * pad - 2;
  const sizes = l.small ? LETTERS.small : LETTERS.large;
  const at = (size: number) => {
    const fits = (text: string) => text.split(" ").every((word) => lineWidth(word) * size <= width);
    const texts = names.map((name) => [15, 13, 11, 9, 0].map((longest) => unstranded(capital(name), longest)).find(fits) ?? null);
    const tall = Math.max(...texts.map((t) => (t === null ? Infinity : linesAt(t, width, size) * size * LEAD)));
    return { texts: texts.map((t, i) => t ?? capital(names[i]!)), size, tall };
  };
  const room = (l.small ? 4 : 4.2) * 18 * LEAD;
  return sizes.map(at).find((x) => x.tall <= room) ?? at(sizes[sizes.length - 1]!);
}

/** The stories that tell a pair's years: having one gives away half of the other. */
export const toldBy = (s: Eggs): string[] => [s.first.of, s.then.of];
