/**
 * The line under Troolies' title: a small joke, a different one each time you come to it. The first
 * is what the game says of itself, and is always there before the first flight; the first of a day says
 * how that day got its name, or, once you've flown to its planet, what there is to beat. None of them gives
 * a story away. No React Native imports, so it is unit-tested.
 */
import { planetOf } from "./days";
import { FIRST_DAY, daysBetween } from "./flight";

export const TAGLINES: readonly string[] = [
  "The truth is weirder.",
  "Big if troo.",
  "You won’t believe stop 5.",
  "Question everything. Even this.",
  "Trust me, I’m a logo.",
  "Pics, and it still didn’t happen.",
  "Lies hate this one weird game.",
  "The truth has its shoes on now.",
  "May contain traces of truth.",
  "Shared by somebody’s uncle.",
  "9 out of 10 goggles agree.",
  "Rumor has it. Rumor’s wrong.",
  "Too weird to be made up.",
  "Look closer. No, closer.",
  "84% of this line is made up.",
  "Source: a friend of a friend.",
  "Oh no, it’s a fact.",
  "Your group chat could use this.",
  "Citation needed.",
  "Everyone’s cousin saw it happen.",
  "Now with 100% more frogs.",
  "Too good to be true? Let’s see.",
  "Sounds legit.",
  "Seen on the internet. So, maybe.",
  "Put your thinking goggles on.",
  "This line may be a lie.",
  "Weird things happen. Check them.",
  "Once more, with evidence.",
];

/** A few days have one of their own (month and day), in place of how the day got its name. */
export const DAY_LINES: Readonly<Record<string, string>> = {
  "01-01": "Same old lies, brand-new year.",
  "02-02": "Didn’t we do this yesterday?",
  "02-14": "Love is blind. Check anyway.",
  "02-29": "Yes, today is real.",
  "03-14": "3.14 checks out. We checked.",
  "04-01": "Trust nobody. Especially today.",
  "07-04": "Those are real fireworks. Enjoy.",
  "10-31": "Some lies wear costumes.",
  "12-24": "Someone’s checking it twice.",
  "12-25": "Someone’s checking it twice.",
  "12-31": "Three, two, one, troo!",
};

/** The line for this visit to the title screen: `visit` counts the day's. `first`: no flight has landed yet. `beat`: your best on the day's planet (week.ts), if there's one to beat. */
export function tagline(day: string, visit: number, first: boolean, beat: string | null = null): string {
  if (first) return TAGLINES[0]!;
  if (visit === 0) return DAY_LINES[day.slice(5)] ?? beat ?? planetOf(day).why;
  const n = TAGLINES.length;
  // A stride that shares nothing with their number, so every one comes up before any comes back.
  return TAGLINES[(((daysBetween(FIRST_DAY, day) * 5 + visit) % n) + n) % n]!;
}
