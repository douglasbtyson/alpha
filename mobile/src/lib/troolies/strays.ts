/**
 * What drifts by on the title screen (Strays.tsx): a story you've heard, which pops at a tap and says its punch
 * line once more, or now and then a thing nobody can account for. Hearing how one ended is how it sticks, and
 * wondering which one that was is half the fun: a tap on the line opens it in My Sky. Nothing from today's
 * flight, nor from the coming week's, whose endings aren't to be given away. No React Native imports, so it
 * is unit-tested.
 */
import { AHEAD, asHeard, heardOn, type Met } from "./flight";
import type { Story } from "./types";

export interface Stray {
  emoji: string;
  /** What it says when it's popped. */
  says: string;
  /** The story it's from; null for lost property. */
  story: Story | null;
}

/** Every so many of them is lost property. */
export const LOST_EVERY = 3;

/** Things adrift, and what there is to say about them. None says anything somebody could take for a fact. */
export const LOST_THINGS: readonly { emoji: string; says: string }[] = [
  { emoji: "🧦", says: "So that’s where they go." },
  { emoji: "🧳", says: "Your luggage. It went to Saturn." },
  { emoji: "🔑", says: "Always in the last galaxy you look." },
  { emoji: "🛸", says: "Just looking, thanks." },
  { emoji: "🍕", says: "Thirty minutes or less, they said." },
  { emoji: "📎", says: "It looks like you’re flying a ship." },
  { emoji: "🥾", says: "One small step. Where’s the other one?" },
  { emoji: "🛒", says: "One wheel is broken. Even here." },
  { emoji: "🎈", says: "Somebody at a fair is still crying." },
  { emoji: "🪴", says: "You were supposed to water this." },
  { emoji: "☂️", says: "Somebody left it on a bus. A fast bus." },
  { emoji: "🦆", says: "Quack. Act natural." },
  { emoji: "📺", says: "Nothing good on up here either." },
  { emoji: "🪑", says: "Is this seat taken? Not anymore." },
  { emoji: "🧀", says: "Not from the Moon. We asked." },
  { emoji: "🎸", says: "The solo is still going." },
  { emoji: "🧻", says: "The last roll in space. Guard it." },
  { emoji: "🏐", says: "Still looking for its island." },
  { emoji: "🥪", says: "Lost since lunch. We won’t say which." },
  { emoji: "🚲", says: "No brakes. No regrets." },
];

/** The stories that may drift by today. `soon`: how many days until each one coming up flies. */
export function strayStories(stories: readonly Story[], met: Record<string, Met | undefined>, today: string, soon: ReadonlyMap<string, number>): Story[] {
  return stories.flatMap((s) => {
    const m = met[s.id];
    return m && heardOn(m) < today && (soon.get(s.id) ?? AHEAD) >= AHEAD ? [asHeard(s, m)] : [];
  });
}

/**
 * The `nth` thing to drift by (from 0) since the game was opened, on the `day`th day: a story out of `from` (`strayStories`) that
 * hasn't yet (`had`) and that `fits` on one line, every other time one that fooled you, if there are any; or lost property.
 */
export function strayFor(nth: number, day: number, from: readonly Story[], { met, had, fits, rand }: { met: Record<string, Met | undefined>; had: ReadonlySet<string>; fits(says: string): boolean; rand(): number }): Stray {
  const left = from.filter((s) => !had.has(s.id) && fits(s.punch));
  if (!left.length || nth % LOST_EVERY === LOST_EVERY - 1) {
    const at = (day * 7 + nth) % LOST_THINGS.length;
    return { ...LOST_THINGS[at]!, story: null };
  }
  const fooled = nth % 2 ? [] : left.filter((s) => met[s.id]!.n > met[s.id]!.ok);
  const among = fooled.length ? fooled : left;
  const story = among[Math.floor(rand() * among.length) % among.length]!;
  return { emoji: story.emoji, says: story.punch, story };
}
