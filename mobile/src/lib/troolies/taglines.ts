/**
 * The line under Troolies' title: a small joke, a different one each time you come to it. The first
 * is what the game says of itself, and is always there before the first flight; the first of a day says
 * how that day got its name, or, once you've flown to its planet, what there is to beat; and the second may
 * be about what you've caught with troonooz itself (`realLine`). None of them gives
 * a story away. No React Native imports, so it is unit-tested.
 */
import type { RecordSummary } from "../types";
import { asBend, slipOf } from "./bend";
import { occasionOn } from "./calendar";
import { planetOf } from "./days";
import { BUILT_IN } from "./deck";
import { FIRST_DAY, daysBetween } from "./flight";
import type { Progress } from "./progress";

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

/** A few days have one of their own (month and day), in place of how the day got its name; so do the ones in calendar.ts. */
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

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The game's one nod to the real thing: how many of your own reviews from the last seven days (`reports`:
 * HQ's list) came back "untrustworthy". It only counts them and never says what they were about, as the phone
 * may be on its way to a friend. With none, it says so when there are three or more and every one of them came back
 * trustworthy, or mostly; null when there's nothing to say.
 */
export function realLine(reports: readonly Pick<RecordSummary, "created_at" | "rating" | "demo">[] | null, now: Date): string | null {
  const lately = (reports ?? []).filter((r) => {
    const ago = now.getTime() - Date.parse(r.created_at);
    return !r.demo && r.rating !== "nothing_to_check" && ago >= 0 && ago < WEEK_MS;
  });
  const caught = lately.filter((r) => r.rating === "untrustworthy").length;
  if (caught > 9) return `${caught} real lies in a week. Wow.`;
  if (caught) return `You caught ${caught === 1 ? "a real lie" : `${caught} real lies`} this week.`;
  return lately.length > 2 && lately.every((r) => r.rating === "trustworthy" || r.rating === "mostly_trustworthy") ? `${lately.length} reviews, no lies. Suspicious.` : null;
}

/**
 * What became of the last lie Oo bought from you (`rumor`: whose, and the day you told it), over the three
 * days after it: it told everyone, then everyone says so, and only then does anybody look it up. Null on
 * any other day.
 */
export function rumorLine(rumor: Progress["rumor"], today: string): string | null {
  const claim = rumor && BUILT_IN.claims.find((c) => c.id === rumor.id);
  const parts = claim ? asBend(claim)?.parts : null;
  const bit = parts?.[slipOf(parts)];
  if (!rumor || !bit?.fib) return null;
  const said = [`I told everyone “${bit.fib}.”`, `Everyone says “${bit.fib}.”`, `Wait. It was “${bit.text}”?`];
  return said[daysBetween(rumor.day, today) - 1] ?? null;
}

/** The line for this visit to the title screen: `visit` counts the day's. `first`: no flight has landed yet. `beat`: your best on the day's planet (week.ts), if there's one to beat, or what became of a lie of yours (`rumorLine`). `real`: what `realLine` has to say, the second time in a day. */
export function tagline(day: string, visit: number, first: boolean, beat: string | null = null, real: string | null = null): string {
  if (first) return TAGLINES[0]!;
  if (visit === 0) return DAY_LINES[day.slice(5)] ?? occasionOn(day)?.line ?? beat ?? planetOf(day).why;
  if (visit === 1 && real) return real;
  const n = TAGLINES.length;
  // A stride that shares nothing with their number, so every one comes up before any comes back.
  return TAGLINES[(((daysBetween(FIRST_DAY, day) * 5 + visit) % n) + n) % n]!;
}
