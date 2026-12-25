/**
 * Chicken or Egg (docs/troolies.md): two things, each in a glass egg, and you tap the one that came
 * first. Then both shake, and the older one hatches first. Every year in it is told by another of the
 * game's stories (`Thing.of`), and so is the page that settles it, so nothing here needs a source of its
 * own. No React Native imports, so it is unit-tested.
 */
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

/** The stories that tell a pair's years: having one gives away half of the other. */
export const toldBy = (s: Eggs): string[] => [s.first.of, s.then.of];
