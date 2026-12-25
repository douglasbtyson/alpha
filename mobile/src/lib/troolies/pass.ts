/**
 * Pass the Lie: Troolies for two people and one phone (docs/troolies.md). One of them gets a sentence,
 * all of it true, bends one bit of it into a lie, and passes the phone. The other may ask them anything,
 * and then has one try to burn the bit that's bent. The true story is told, and the lying changes hands.
 * On the first lap Oo has a lie ready for every bit; from the second on they can write their own, or leave
 * it all true and let the other one look for a lie that isn't there; and on the last one Oo has none left
 * and everything counts double. Dead even after that, they each tell one more. The sentences are the ones
 * of Fix the Fib and Your Turn to Lie. No React Native imports, so it is unit-tested.
 */
import { SLIPS, asBend, slipOf } from "./bend";
import { inPlayOrder, inSeason, shuffled, spoils, type Picking } from "./flight";
import { mended } from "./fib";
import { lineWidth } from "./layout";
import { asYours } from "./share";
import { Called, called, crowned, scores, type Hat, type Told } from "./table";
import type { Bend, Deck, Part, Story } from "./types";

/** One of the two of them. */
export type Seat = 0 | 1;
export const other = (seat: Seat): Seat => (seat ? 0 : 1);

/** Whose lies there are to tell on a lap: Oo's; Oo's or their own; only their own. */
export type Lies = "oo" | "either" | "own";
/** Lap by lap, the first time two people play; and from the second game on, when they know how it goes. */
export const LAPS: readonly Lies[] = ["oo", "either", "own"];
export const AGAIN: readonly Lies[] = ["either", "either", "own"];
/** Both of them lie once a lap; and once more after the last one when they're dead even. */
export const TURNS = LAPS.length * 2;
export const MORE = 2;

/** Whether the sentence may be left as it is, every bit of it true. Not on the first lap: there you find out how it goes. */
export const mayStay = (t: Pick<PassTurn, "lies">): boolean => t.lies !== "oo";

/** One turn: a true sentence, who bends it, with whose lies, what the other one does in the meantime, how to keep a straight face, and what the other one may try before they tap. */
export interface PassTurn {
  story: Bend;
  liar: Seat;
  lies: Lies;
  away: string;
  coach: string;
  grill: string;
}

/** What was bent, and into what; `own`: in the liar's own words. Where there's `null` for one, they left it all true. */
export interface Lie {
  bit: number;
  text: string;
  own: boolean;
}

/** Whether they were found out: the bit that's bent was burned (`guess`), or it was all true and so said the other one (`null`). */
export const foundOut = (lie: Lie | null, guess: number | null): boolean => guess === (lie ? lie.bit : null);

/** Whether a turn counts double. */
export const doubled = (t: Pick<PassTurn, "lies">): boolean => t.lies === "own";
/** What there is in a turn for whoever sees through it, or for whoever gets away with it: that's the harder of the two, and it's what everybody's here for. */
export const worthOf = (t: Pick<PassTurn, "lies">, found: boolean): number => (found ? 1 : 2) * (doubled(t) ? 2 : 1);

/** How a turn went, for the points (`scores` in table.ts). */
export const wentAs = (t: PassTurn, found: boolean): Told => ({ liar: t.liar, fell: found ? [] : [other(t.liar)], sly: true, ...(doubled(t) ? { twice: true } : {}) });

/** Whether they're dead even: as many points each, and as many lies that got by. */
export const even = (told: readonly Told[]): boolean => crowned(scores(2, told)).length > 1;
/** Whether there's another turn after this one (counted from 0): until the last lap is over, and for one lap more when they're dead even then. */
export const goesOn = (at: number, told: readonly Told[]): boolean => (at + 1 === TURNS ? even(told) : at + 1 < TURNS + MORE);

/**
 * What there is to try before you tap: a lie is told by a person, and this one's sitting right there.
 * "{}" is whoever told it. One a turn, and none twice in a game.
 */
export const GRILLS: readonly string[] = [
  "Make {} read it out loud.",
  "Ask {} to point at the lie.",
  "Hover over each bit. Watch their face.",
  "Stare at {} for five seconds.",
  "Ask {} for their favorite bit.",
  "Say “I know this one.” Watch them sweat.",
  "Ask {} who told them that.",
  "Say “Interesting.” Then wait.",
  "Nod very slowly. Say nothing.",
  "Ask {} to swear on their pillow.",
  "Point at one bit and say “Cute.”",
  "Ask {} to look you in the eye.",
  "Ask {} what they had for lunch.",
  "Ask {} how that even happens.",
  "Ask {} for one more detail.",
  "Ask {} to bet their dessert on it.",
  "Pretend to pick one. Watch {}.",
  "Say “Nice try.” See who laughs.",
  "Ask {} “Why?” Then ask it again.",
  "Ask {} what Mom would say.",
];
export const grilled = (grill: string, liar: Hat): string => grill.replace("{}", called(liar));

/** And what whoever lied can do about that: how to look while the other one looks at you. */
export const COACH: readonly string[] = [
  "Say less. Liars explain.",
  "Now look worried about another bit.",
  "Hand it over like it’s nothing.",
  "Look them right in the eye.",
  "Laugh at the wrong bit.",
  "Don’t look at your lie. Don’t.",
  "Defend a true bit. Loudly.",
  "Have a story ready. A short one.",
  "Blink normally. If you can.",
  "Sigh. You’re bored already.",
  "Practice your innocent face.",
  "Swear on something. Anything.",
  "Answer with a question.",
  "Have a name ready. Steve works.",
  "Shrug. A lot.",
  "Hum. Innocent people hum.",
];

/** What the other one does while you're at it: "{}" is who that is. */
export const AWAY: readonly string[] = [
  "{}, look away and hum something.",
  "{}, eyes shut. No peeking.",
  "{}, study the ceiling.",
  "{}, turn around. Slowly.",
  "{}, look away. Plan a question.",
  "{}, admire the nearest wall.",
  "{}, count your fingers. Twice.",
  "{}, look away. Look busy.",
];

/** Some of the lines there are, in any order, the ones that weren't in the game before this one first. */
function lines(all: readonly string[], had: readonly string[], rand: () => number): string[] {
  const now = shuffled(all, rand);
  return [...now.filter((x) => !had.includes(x)), ...now.filter((x) => had.includes(x))];
}

/**
 * What the two of them get, with a lap to spare for a tie: sentences neither has heard here before
 * (`told`), the ones the phone's owner hasn't met on a flight first, or it wouldn't be fair, but for those
 * a flight has coming up. Never two about the same thing in a row. `before`: the game they've just had;
 * now they know how it goes, and may write their own from the start.
 */
export function dealPass(deck: Deck, how: Picking, told: ReadonlySet<string> = new Set(), before: readonly PassTurn[] = []): PassTurn[] {
  const all = deck.claims.filter((s) => s.fib?.bend && inSeason(s, how.month));
  const pools = [all.filter((s) => !told.has(s.id) && !how.met[s.id] && !spoils(s, how.soon)), all.filter((s) => !told.has(s.id) && !spoils(s, how.soon)), all.filter((s) => !told.has(s.id)), all];
  const left = inPlayOrder(pools.find((p) => p.length >= TURNS + MORE) ?? all, how);
  const [away, coach, grill] = ([[AWAY, "away"], [COACH, "coach"], [GRILLS, "grill"]] as const).map(([all, key]) => lines(all, before.map((t) => t[key]), how.rand)) as [string[], string[], string[]];
  const laps = before.length ? AGAIN : LAPS;
  const turns: PassTurn[] = [];
  while (turns.length < TURNS + MORE && left.length) {
    const n = turns.length;
    const last = turns[n - 1]?.story.topic;
    const [s] = left.splice(Math.max(0, left.findIndex((x) => x.topic !== last)), 1);
    turns.push({ story: asBend(s!)!, liar: (n % 2) as Seat, lies: laps[Math.floor(n / 2)] ?? "own", away: away[n]!, coach: coach[n]!, grill: grill[n]! });
  }
  return turns;
}

/** The longest lie of your own: it has to fit on a tile, on the narrowest iPhone (in letters, and in shares of their size for one that's all capitals or ducks). */
export const LONGEST = 24;
export const WIDEST = 17;
/** What's typed, or as much of it as there's room for. */
export function trimmed(typed: string): string {
  const all = [...typed];
  while (all.join("").length > LONGEST || lineWidth(all.join("")) > WIDEST) all.pop();
  return all.join("");
}
/** How many more letters fit. */
export const roomLeft = (typed: string): number => Math.max(0, Math.min(LONGEST - typed.length, Math.floor((WIDEST - lineWidth(typed)) / 0.61)));

/** How a bit is written, where that has nothing to do with what it says: in quotes, and with the period that ends a sentence. A lie without them would stand out. */
const dress = (so: string) => ({ open: so.startsWith("“") ? "“" : "", close: /[.?!]?”?$/.exec(so)![0] });
/** Only the words of it, to tell whether two say the same. */
const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^(a|an|the) /, "");

/** A lie in somebody's own words, as it stands in the sentence: neat, in the quotes and with the period, the dollar sign and the capital that what's so has there. "" when there's nothing to tell. */
export function neat(parts: readonly Part[], bit: number, typed: string): string {
  const so = parts[bit]!.text;
  const { open, close } = dress(so);
  let s = typed
    .replace(/\s+/g, " ")
    .replace(/"/g, "”")
    .replace(/'/g, "’")
    // (Two taps on the space bar put a period there, too.)
    .replace(/[\s.]+$/, "")
    .trim();
  if (open) s = s.replace(/[“”]/g, "");
  // (A picture says something, too.)
  if (!words(s) && !/[^ -~]/.test(s.replace(/[“”‘’]/g, ""))) return "";
  if (close && !close.startsWith("”")) s = s.replace(/[?!]+$/, "");
  if (so.startsWith("$") && /^\d/.test(s)) s = `$${s}`;
  if (/^\$?\d{4,}$/.test(s) && /\d,\d{3}/.test(so)) s = s.replace(/\B(?=(\d{3})+$)/g, ",");
  // (A capital, where a sentence starts with it.)
  if (/(^|[.?!]”? )$/.test(before(parts, bit))) s = s.charAt(0).toUpperCase() + s.slice(1);
  return `${open}${s}${close}`;
}

/** What stands in front of a bit. */
const before = (parts: readonly Part[], bit: number) =>
  parts
    .slice(0, bit)
    .map((p) => p.text)
    .join("");

/** Whether it's no lie at all: what's so, said over again. */
export const isTrue = (parts: readonly Part[], bit: number, typed: string): boolean => words(typed) !== "" && words(neat(parts, bit, typed)) === words(parts[bit]!.text);

/** Whether a word is said with an "an" in front of it. */
const sung = (lie: string): boolean => {
  const w = lie.toLowerCase().replace(/^[^\p{L}\p{N}]+/u, "");
  return /^(hour|honest|honor|heir|x-|(8\d*|11|18)(\D|$))/.test(w) || (/^[aeiou]/.test(w) && !/^(uni[^nm]|use|usu|eu|one\b|once|ufo|u[sk]\b|ukr|ut[ai])/.test(w));
};

/** The sentence as it's told: with the lie in it, if there is one, and nothing to show which of its bits that is. An "a" in front of it goes by what was written: "a octopus" would give it away. */
export function asTold(parts: readonly Part[], lie: Pick<Lie, "bit" | "text"> | null): Part[] {
  const { bit, text } = lie ?? { bit: -1, text: "" };
  return parts.map((p, i) => {
    if (i === bit) return { text: p.text, bit: true, fib: text };
    if (p.bit) return { text: p.text, bit: true };
    return lie && i === bit - 1 ? { text: p.text.replace(/\b(a)n? $/i, (_all, a: string) => `${a}${sung(text) ? "n" : ""} `) } : p;
  });
}

/** For its answer card: what was said, struck out, with what's so next to it. */
export const asCaught = (parts: readonly Part[], lie: Pick<Lie, "bit" | "text"> | null): Part[] => parts.map((p, i) => (p.bit ? { text: p.text, bit: true, ...(i === lie?.bit ? { fib: lie.text } : {}) } : p));

/** What Oo makes of a lie in your own words, one that got by and one that didn't; and of the plain truth, believed or burned. */
export const REMARKS = {
  sold: ["I almost fell for it, too.", "Hire them. I need help.", "Sleep with one eye open.", "I’m taking notes.", "They’re better than me."],
  caught: ["Nice try. I’ve told worse.", "I would’ve bought it.", "Their ears gave it away.", "Points for imagination.", "Even I had doubts."],
  honest: ["The truth? In MY game?", "Boring. I would’ve lied.", "Honest people. Gross.", "You trust people? Cute.", "I had nothing to do."],
  doubted: ["The truth. Works every time.", "You burned a true story!", "Best lie there is: none.", "It was just that weird.", "I told you nothing."],
} as const;

/** One of Oo's own lies that only the liar ever saw, the odder kind: for the very bit they bent if there's one ("I’d have said “hugs.”"), or else for another ("“Moon”? I’d say “block.”"). */
function instead(parts: readonly Part[], bit: number): string | null {
  const bare = (x: string) => x.replace(/^“|[.,”]+$/g, "");
  const odd = parts.flatMap((p, i) => (p.bit && i !== slipOf(parts) ? [{ here: i === bit, text: i === bit ? `I’d have said “${bare(p.fib!)}.”` : `“${bare(p.text)}”? I’d say “${bare(p.fib!)}.”` }] : [])).filter((x) => x.text.length <= OO_SAYS);
  return (odd.find((x) => x.here) ?? odd.sort((a, b) => b.text.length - a.text.length)[0])?.text ?? null;
}
/** The most letters its bubble on the answer card has room for. */
const OO_SAYS = 28;

/** What Oo has to say about how a turn went: what it always says to its own odd lies; on a dull one, what nobody checks, or that somebody did; and on your own words, or none, what it makes of those, or what it would have told. */
export function remark(t: PassTurn, lie: Lie | null, found: boolean, nth: number): string {
  if (!lie) return REMARKS[found ? "honest" : "doubted"][nth % REMARKS.honest.length]!;
  const p = t.story.parts[lie.bit]!;
  if (lie.own) return (found ? instead(t.story.parts, lie.bit) : null) ?? REMARKS[found ? "caught" : "sold"][nth % REMARKS.sold.length]!;
  if (!p.slip) return p.oo!;
  const { nobody } = SLIPS[p.slip];
  return found ? nobody.replace("Nobody checks", "Somebody checked").replace(".", "!") : nobody;
}

/** How a turn went, in so many words, to whoever tapped; and early on, that there's somebody who'd like to see it, too. */
export function howItWent(liar: Hat, lie: Lie | null, found: boolean, nth: number): string {
  const who = called(liar);
  if (!lie) return found ? `${Called(liar)} didn’t lie. You knew.` : `${Called(liar)} never touched it.`;
  const went = found ? (lie.own ? `You saw right through ${who}.` : `You caught ${who}.`) : lie.own ? `You fell for ${who}’s very own lie.` : `That’s 2 points for ${who}.`;
  return nth < 2 ? `${went} Show them!` : went;
}

/** One of the lies, with a frame around it: whose it was, what it was (or that it was none), and whether they got away with it. */
export interface Framed {
  turn: PassTurn;
  lie: Lie | null;
  sold: boolean;
}

/**
 * What the two of them will still laugh about tomorrow: a lie in somebody's own words, one that got by if
 * there is one; or else a true story that got burned. Of two, the one by whoever hasn't got the crown.
 */
export function framed(turns: readonly PassTurn[], lies: readonly (Lie | null)[], told: readonly Told[]): Framed | null {
  const [a, b] = scores(2, told).map((s) => s.points) as [number, number];
  const lost: Seat | null = a === b ? null : a < b ? 0 : 1;
  let best: (Framed & { worth: number }) | null = null;
  turns.forEach((turn, i) => {
    const lie = lies[i];
    if (lie === undefined || !told[i]) return;
    const sold = told[i]!.fell.length > 0;
    if (lie ? !lie.own : !sold) return;
    const worth = (sold ? (lie ? 8 : 4) : 0) + (turn.liar === lost ? 2 : 0) + i / turns.length;
    if (!best || worth > best.worth) best = { turn, lie, sold, worth };
  });
  return best;
}

/** Who told it, and what came of that. */
export function signed({ turn, lie, sold }: Framed, hats: readonly [Hat, Hat]): string {
  const [who, them] = [Called(hats[turn.liar]), Called(hats[other(turn.liar)])];
  return lie ? `${who} said it. ${them} ${sold ? "bought it" : "didn’t buy it"}.` : `${who} told the truth. ${them} burned it.`;
}

/** For a friend to try: the same sentence, with the same lie in it; or, where there was none, whether they'd have believed it. */
export const tryIt = ({ turn: { story }, lie }: Framed): Story => (lie ? asYours({ ...story, parts: asTold(story.parts, lie) }, lie.bit) : { ...story.of, say: mended(story.parts), troo: true });

/** Two hats to start with: the ones they had, or any two. */
export function twoHats(all: readonly Hat[], had: readonly Hat[], rand: () => number): [Hat, Hat] {
  const [a, b] = had.filter((h) => all.some((x) => x.id === h.id)).length === 2 ? had : shuffled(all, rand);
  return [a!, b!];
}
/** The next hat there is for one of them, past the one the other has on. */
export function nextHat(all: readonly Hat[], hats: readonly [Hat, Hat], seat: Seat): Hat {
  const at = all.findIndex((h) => h.id === hats[seat].id);
  for (let i = 1; i <= all.length; i += 1) {
    const h = all[(at + i) % all.length]!;
    if (h.id !== hats[other(seat)].id) return h;
  }
  return hats[seat];
}
