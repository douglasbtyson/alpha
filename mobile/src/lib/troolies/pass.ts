/**
 * Pass the Lie: Troolies for two people and one phone (docs/troolies.md). One of them gets a sentence,
 * all of it true, bends one bit of it into a lie, and passes the phone. The other may ask them anything,
 * and then has one try to burn the bit that's bent. The true story is told, and the lying changes hands.
 * Oo has a lie or two ready for every bit, or they write their own, or leave it all true and let the
 * other one look for a lie that isn't there; and on the last lap Oo has none left and everything counts
 * double. Dead even after that, one last lie decides it. The sentences are the ones of Fix the Fib and
 * Your Turn to Lie. No React Native imports, so it is unit-tested.
 */
import { SLIPS, asBend } from "./bend";
import { inPlayOrder, inSeason, shuffled, spoils, type Picking } from "./flight";
import { mended } from "./fib";
import { lineWidth } from "./layout";
import { asYours } from "./share";
import { Called, called, scores, type Hat, type Told } from "./table";
import type { Bend, Deck, Part, Story } from "./types";

/** One of the two of them. */
export type Seat = 0 | 1;
export const other = (seat: Seat): Seat => (seat ? 0 : 1);

/** Three laps, and both of them lie once on each. Dead even after that, there's one more turn: whoever that goes to has won, so it can't end in a tie. */
export const TURNS = 6;
export const MORE = 1;

/** One turn: a true sentence, who bends it, and what the two of them are told to do meanwhile (`LINES`). */
export interface PassTurn extends Readonly<Record<keyof typeof LINES, string>> {
  story: Bend;
  liar: Seat;
  /** On the last lap: only a lie of their own will do, or none, and it counts double. */
  own: boolean;
}

/** What was bent, and into what; `own`: in the liar's own words. Where there's `null` for one, they left it all true. */
export interface Lie {
  bit: number;
  text: string;
  own: boolean;
}

/** Whether they were found out: the bit that's bent was burned (`guess`), or it was all true and so said the other one (`null`). */
export const foundOut = (lie: Lie | null, guess: number | null): boolean => guess === (lie ? lie.bit : null);

/** What there is in a turn for whoever sees through it, or for whoever gets away with it: that's the harder of the two, and it's what everybody's here for. */
export const worthOf = (t: Pick<PassTurn, "own">, found: boolean): number => (found ? 1 : 2) * (t.own ? 2 : 1);

/** How a turn went, for the points (`scores` in table.ts). */
export const wentAs = (t: PassTurn, found: boolean): Told => ({ liar: t.liar, fell: found ? [] : [other(t.liar)], sly: true, ...(t.own ? { twice: true } : {}) });

/** Whether they have as many points each. (How many lies got by doesn't come into it: a crown for that looks rigged.) */
export function even(told: readonly Told[]): boolean {
  const [a, b] = scores(2, told);
  return a!.points === b!.points;
}
/** Whether there's another turn after this one (counted from 0): until the last lap is over, and then only the one that settles a tie. */
export const goesOn = (at: number, told: readonly Told[]): boolean => at + 1 < TURNS || (at + 1 === TURNS && even(told));

/** Who has the crown before the last turn of the last lap, whatever comes of that: they're further ahead than it pays. Null while there's something to play for. */
export function crownedEarly(turns: readonly PassTurn[], told: readonly Told[]): Seat | null {
  const last = turns[TURNS - 1];
  if (!last || told.length < TURNS - 1) return null;
  const [found, sold] = [true, false].map((x) => {
    const [a, b] = scores(2, [...told.slice(0, TURNS - 1), wentAs(last, x)]);
    return Math.sign(a!.points - b!.points);
  });
  return found === sold && found ? (found > 0 ? 0 : 1) : null;
}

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
export const grilled = (line: string, liar: Hat): string => line.replace(/^\{\}/, Called(liar)).replace("{}", called(liar));

/** And once they've picked a bit: there's no second try. */
export const SURE: readonly string[] = [
  "One try. Look at {}.",
  "One try. Is {} blinking?",
  "One try. Smile at {} first.",
  "One try. Ask {} “Really?”",
  "One try. Listen to {} breathe.",
  "One try. Is {} smiling?",
  "One try. Look at {} again.",
  "One try. No pressure.",
  "One try. Does {} look smug?",
  "One try. Count to three first.",
  "One try. Trust your nose.",
  "One try. Is {} too calm?",
  "One try. Watch {} swallow.",
  "One try. Think of your dessert.",
];

/** What the two of them read as the phone goes across. */
export const HANDED: readonly string[] = [
  "{} may have lied. Or not.",
  "{} would never lie. Right?",
  "{} looks very innocent.",
  "{} has a story for you.",
  "{} swears it’s all true.",
  "Trust {}. Or don’t.",
  "{} is smiling. Why?",
  "{} is taking questions.",
];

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

/** What to do when there's no lie to hide: it takes far less time than a lie does, and the other one can hear that. */
export const GUILTY: readonly string[] = [
  "Now look guilty.",
  "Pretend to type something.",
  "Now sweat a little.",
  "Take your time. They’re waiting.",
  "Giggle once. Then stop.",
  "Say “hmm.” Twice.",
  "Sigh, as if it were hard.",
  "Smirk. Then stop smirking.",
];

/** What Oo makes of a lie of your own, before the phone goes across. */
export const NICE: readonly string[] = ["NICE ONE", "OH, GOOD", "WICKED", "THAT’S EVIL", "OOH, MEAN", "DEVIOUS", "I’D BUY IT", "NOT BAD"];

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

/** Everything the two of them are told to do, by what it's for: every turn has one of each, and no game has any of them twice. */
export const LINES = { away: AWAY, coach: COACH, grill: GRILLS, sure: SURE, handed: HANDED, guilty: GUILTY, nice: NICE } as const;

/** Some of the lines there are, in any order, the ones that weren't in the game before this one first. */
function lines(all: readonly string[], had: readonly string[], rand: () => number): string[] {
  const now = shuffled(all, rand);
  return [...now.filter((x) => !had.includes(x)), ...now.filter((x) => had.includes(x))];
}

/** How many sentences of other subjects there are between two of the same. */
const APART = 3;
/** Whether two stories have an animal, or a thing, in common. */
const alike = (a: Pick<Story, "emoji">, b: Pick<Story, "emoji">) => a.emoji === b.emoji;

/**
 * What the two of them get, with one to spare for a tie (Oo tosses a coin for who tells it): sentences
 * neither has heard here before (`told`), the ones the phone's owner hasn't met on a flight first, or it
 * wouldn't be fair, but for those a flight has coming up. Never two with the same picture, or two dogs
 * run two races, nor two of the same subject close together. `before`: the game they've just had, whose
 * lines they've heard.
 */
export function dealPass(deck: Deck, how: Picking, told: ReadonlySet<string> = new Set(), before: readonly PassTurn[] = []): PassTurn[] {
  const all = deck.claims.filter((s) => s.fib?.bend && inSeason(s, how.month));
  const pools = [all.filter((s) => !told.has(s.id) && !how.met[s.id] && !spoils(s, how.soon)), all.filter((s) => !told.has(s.id) && !spoils(s, how.soon)), all.filter((s) => !told.has(s.id)), all];
  const left = inPlayOrder(pools.find((p) => p.length >= TURNS + MORE) ?? all, how);
  const said = (Object.keys(LINES) as (keyof typeof LINES)[]).map((key) => [key, lines(LINES[key], before.map((t) => t[key]), how.rand)] as const);
  const turns: PassTurn[] = [];
  while (turns.length < TURNS + MORE && left.length) {
    const n = turns.length;
    const near = turns.slice(-APART).map((t) => t.story.topic);
    const next = left.findIndex((x) => !near.includes(x.topic) && !turns.some((t) => alike(t.story, x)));
    const [s] = left.splice(Math.max(0, next >= 0 ? next : left.findIndex((x) => x.topic !== near[near.length - 1])), 1);
    turns.push({ story: asBend(s!)!, liar: n < TURNS ? ((n % 2) as Seat) : how.rand() < 0.5 ? 0 : 1, own: n >= TURNS - 2, ...(Object.fromEntries(said.map(([key, all]) => [key, all[n]!])) as Record<keyof typeof LINES, string>) });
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
const ARTICLE = /^(a|an|the)$/i;
/** After these an "a" is one too many: there's one already, or it says whose, how many, or what kind. */
const TAKEN = /^(a|an|the|his|her|its|their|own|one|two|some|pet|tall|peeled|banned|bad|olympic|\d[\d,]*\d|.+’s)$/i;
const NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
/** What's left of a text to tell whether two say the same, however they're spelled: "Haagen Dazs" and "Häagen-Dazs", "wolf dog" and "wolfdog", "10" and "ten". */
const bare = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f’'.,]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(a|an|the) /, "")
    .split(" ")
    .map((w) => (NUMBERS.includes(w) ? String(NUMBERS.indexOf(w)) : w))
    .join("");

/** A lie in somebody's own words, as it stands in the sentence: neat, in the quotes and with the period, the dollar sign and the capital that what's so has there. "" when there's nothing to tell. */
export function neat(parts: readonly Part[], bit: number, typed: string): string {
  const so = parts[bit]!.text;
  const { open, close } = dress(so);
  let s = typed
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(^| )"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/'/g, "’");
  // (Where it's in quotes as it is, it needs none of its own.)
  if (open) s = s.replace(/[“”]/g, "");
  // (Two taps on the space bar put a period there, too.)
  s = s.replace(/[\s.]+(”?)$/, "$1").trim();
  // ("An an Italian", "his a hat": there's no room for a second one. And one that was dictated comes with a capital.)
  const [there, first = "", rest] = [/(\S+) $/.exec(before(parts, bit))?.[1] ?? "", ...(/^(\S+) (.+)$/.exec(s)?.slice(1) ?? [])];
  if (rest && (first.toLowerCase() === there.toLowerCase() || (ARTICLE.test(first) && TAKEN.test(there)))) s = rest;
  else if (rest && !open && ARTICLE.test(first)) s = `${first.toLowerCase()} ${rest}`;
  // (A picture says something, too.)
  if (!bare(s) && !/[^ -~]/.test(s.replace(/[“”‘’]/g, ""))) return "";
  if (close && !close.startsWith("”")) s = s.replace(/[?!]+(”?)$/, "$1");
  if (so.startsWith("$") && /^\d/.test(s)) s = `$${s}`;
  if (/^\$?\d{4,}$/.test(s) && /\d,\d{3}/.test(so)) s = s.replace(/\B(?=(\d{3})+$)/g, ",");
  // (A capital, where a sentence starts with it.)
  if (/(^|[.?!]”? )$/.test(before(parts, bit))) s = s.charAt(0).toUpperCase() + s.slice(1);
  // (The period that ends the sentence goes inside of quotes.)
  if (close === "." && s.endsWith("”")) return `${s.slice(0, -1)}.”`;
  return `${open}${s}${close}`;
}

/** What stands in front of a bit. */
const before = (parts: readonly Part[], bit: number) =>
  parts
    .slice(0, bit)
    .map((p) => p.text)
    .join("");

/** Whether it's no lie at all: what's so, said over again, or called something else. */
export function isTrue(parts: readonly Part[], bit: number, typed: string): boolean {
  const told = bare(typed) && bare(neat(parts, bit, typed));
  const { text, same = [] } = parts[bit]!;
  return told !== "" && [text, ...same].some((so) => bare(so) === told);
}

/** Said letter by letter, from one that starts like "eff" or "ex": "an FBI agent", "an Xbox", "an M&M". */
const SPELLED = /^(x|xl|xbox|x-?rays?|rv|mp3|m&m|mvp|mri|suv|sos|snl|fbi|fda|hbo|lcd|lsd|mlb|nba|nbc|nfl|nhl|nypd|lapd)s?\b/i;
const CAPITALS = /^[FHLMNRSX][B-DF-HJ-NP-TV-XZ\d]*\b/;
/** And the other way around: they start with a vowel, but nobody says it: "a unicorn", "a USB stick", "a one-eyed cat", "a Ouija board". */
const SILENT = /^(uni(?![dmnr])|unanim|us[eu]|us\b|usa\b|usb|uk\b|u[kr][aeiru]|ups\b|url|uv\b|ufo|u\b|ut[aeio]|eu|ewe|one\b|once|oui)/;
/** Whether a word is said with an "an" in front of it. */
const sung = (lie: string): boolean => {
  const first = lie.replace(/^[^\p{L}\p{N}]+/u, "");
  const w = first.toLowerCase();
  return SPELLED.test(w) || CAPITALS.test(first) || /^(hour|honest|honor|heir|herb(s|al)?\b|18\d\d|(8\d*|11|18)(\D|$))/.test(w) || (/^[aeiou]/.test(w) && !SILENT.test(w));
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

/** What Oo makes of a lie in your own words, one that got by and one that didn't; of a plain one, the same; and of the truth, believed or burned. */
export const REMARKS = {
  plain: ["So dull, it had to be true.", "Boring lies work best.", "I’d have bought that, too.", "My jokes never work. Sigh."],
  dull: ["Good lie. Wrong face.", "Dull, but not dull enough.", "They blinked. I saw it.", "My joke was better, anyway."],
  sold: ["I almost fell for it, too.", "Hire them. I need help.", "Sleep with one eye open.", "I’m taking notes.", "They’re better than me."],
  caught: ["Nice try. I’ve told worse.", "I would’ve bought it.", "Their ears gave it away.", "Points for imagination.", "Even I had doubts."],
  honest: ["The truth? In MY game?", "Boring. I would’ve lied.", "Honest people. Gross.", "You trust people? Cute.", "I had nothing to do."],
  doubted: ["The truth. Works every time.", "You burned a true story!", "Best lie there is: none.", "It was just that weird.", "I told you nothing."],
} as const;

/** Oo's odd lies that weren't told, each with what Oo has to say to it: only the liar ever saw them, and on the last lap not even they did. They're too good to go to waste, so both of them get to read those with the true story. */
export const unsaid = (t: PassTurn, lie: Lie | null): Part[] => t.story.parts.filter((p, i) => p.bit && !p.slip && !(lie?.bit === i && lie.text === p.fib));

/** What Oo has to say about how a turn went: what it always says to its own odd lies; on a dull one, what nobody checks, or that somebody did; and on your own words, or none, what it makes of those. */
export function remark(t: PassTurn, lie: Lie | null, found: boolean, nth: number): string {
  if (!lie) return REMARKS[found ? "honest" : "doubted"][nth % REMARKS.honest.length]!;
  const p = t.story.parts[lie.bit]!;
  if (lie.own) return REMARKS[found ? "caught" : "sold"][nth % REMARKS.sold.length]!;
  if (lie.text === p.plain) return REMARKS[found ? "dull" : "plain"][nth % REMARKS.plain.length]!;
  if (!p.slip) return p.oo!;
  const { nobody } = SLIPS[p.slip];
  return found ? nobody.replace("Nobody checks", "Somebody checked").replace(".", "!") : nobody;
}

/** How a turn went, in so many words, to whoever tapped, with the points when they aren't theirs; and early on, that there's somebody who'd like to see it, too. */
export function howItWent(t: PassTurn, liar: Hat, lie: Lie | null, found: boolean, nth: number): string {
  const who = called(liar);
  const went = !found
    ? `That’s ${worthOf(t, false)} points for ${who}${!lie ? ", for doing nothing" : lie.own ? "’s very own lie" : ""}.`
    : !lie
      ? `${Called(liar)} didn’t lie. You knew.`
      : lie.own
        ? `You saw right through ${who}.`
        : `You caught ${who}.`;
  return nth < 2 ? `${went} Show them!` : went;
}

/** One of the lies, with a frame around it: whose it was, what it was (or that it was none), and whether they got away with it. */
export interface Framed {
  turn: PassTurn;
  lie: Lie | null;
  sold: boolean;
}

/**
 * What the two of them will still laugh about tomorrow, the best of it first: every lie in somebody's own
 * words, and the true stories that got burned. One that got by goes before one that didn't, and of two,
 * the one by whoever hasn't got the crown. But when that was settled before the last turn, the last one
 * comes first of all: there was nothing else left to win with it, and that's what it was told for.
 */
export function framed(turns: readonly PassTurn[], lies: readonly (Lie | null)[], told: readonly Told[]): Framed[] {
  const [a, b] = scores(2, told).map((s) => s.points) as [number, number];
  const lost: Seat | null = a === b ? null : a < b ? 0 : 1;
  const famous = crownedEarly(turns, told) === null ? null : TURNS - 1;
  return turns
    .flatMap((turn, i) => {
      const lie = lies[i];
      if (lie === undefined || !told[i]) return [];
      const sold = told[i]!.fell.length > 0;
      if (lie ? !lie.own : !sold) return [];
      return [{ turn, lie, sold, worth: (i === famous ? 16 : 0) + (sold ? (lie ? 8 : 4) : 0) + (turn.liar === lost ? 2 : 0) + i / turns.length }];
    })
    .sort((x, y) => y.worth - x.worth)
    .map(({ turn, lie, sold }) => ({ turn, lie, sold }));
}

/** Who told it, and what came of that. */
export function signed({ turn, lie, sold }: Framed, hats: readonly [Hat, Hat]): string {
  const [who, them] = [Called(hats[turn.liar]), Called(hats[other(turn.liar)])];
  return lie ? `${who} said it. ${them} ${sold ? "bought it" : "didn’t buy it"}.` : `${who} told the truth. ${them} burned it.`;
}

/** For a friend to try: the same sentence, with the same lie in it; or, where there was none, whether they'd have believed it. */
export const tryIt = ({ turn: { story }, lie }: Framed): Story => (lie ? asYours({ ...story, parts: asTold(story.parts, lie) }, lie.bit) : { ...story.of, say: mended(story.parts), troo: true, punch: story.punch });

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
