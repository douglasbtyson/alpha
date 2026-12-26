/**
 * Pass the Lie: Troolies for two people and one phone (docs/troolies.md). One of them gets a sentence,
 * all of it true, bends one bit of it into a lie, and passes the phone. The other may ask them anything,
 * and then has one try to burn the bit that's bent. The true story is told, and the lying changes hands.
 * Oo has a lie or two ready for every bit, or they write their own, or leave it all true and let the
 * other one look for a lie that isn't there; and on the last lap Oo has none left. After that there's
 * always one last lie, for the crown, told by whoever is behind: get it by the other one, and it's
 * theirs. The further ahead that one is, the more tries they have to catch it. The sentences are the ones
 * of Fix the Fib and Your Turn to Lie. No React Native imports, so it is unit-tested.
 */
import { SLIPS, asBend, hasBend } from "./bend";
import { inPlayOrder, inSeason, shuffled, spoils, type Picking } from "./flight";
import { mended } from "./fib";
import { lineWidth } from "./layout";
import { asYours } from "./share";
import { Called, called, scores, type Hat, type Score, type Told } from "./table";
import type { Bend, Deck, Part, Story } from "./types";

/** One of the two of them. */
export type Seat = 0 | 1;
export const other = (seat: Seat): Seat => (seat ? 0 : 1);

/** Three laps, and both of them lie once on each; and then one last lie, which goes to whoever is behind. Whoever that goes well for has won, so it can't end in a tie, and there's something to win until the end. */
export const TURNS = 6;
export const MORE = 1;

/** One turn: a true sentence, who bends it, and what the two of them are told to do meanwhile (`LINES`). */
export interface PassTurn extends Readonly<Record<keyof typeof LINES, string>> {
  story: Bend;
  liar: Seat;
  /** On the last lap, and for the last lie: only one of their own will do, or none. */
  own: boolean;
}

/** What was bent, and into what; `own`: in the liar's own words. Where there's `null` for one, they left it all true. */
export interface Lie {
  bit: number;
  text: string;
  own: boolean;
}

/** One bit of the sentence, by its place in it; or none of them: it's all true. */
export type Guess = number | "none";

/** Whether they were found out: the bit that's bent was burned, or it was all true and so said the other one. */
export const foundOut = (lie: Pick<Lie, "bit"> | null, guess: Guess): boolean => guess === (lie ? lie.bit : "none");

/** What there is in a turn for whoever sees through it, or for whoever gets away with it: that's the harder of the two, and it's what everybody's here for. */
export const worthOf = (found: boolean): number => (found ? 1 : 2);

/** How a turn went, for the points (`scores` in table.ts). */
export const wentAs = (t: Pick<PassTurn, "liar">, found: boolean): Told => ({ liar: t.liar, fell: found ? [] : [other(t.liar)], sly: true });

/** What both of them have from the three laps. The last lie is for the crown, not for points. */
export const pointsOf = (told: readonly Told[]): Score[] => scores(2, told.slice(0, TURNS));

/** Whoever is behind, and by how many lies that got by (each of those is three points between them). Null when they're dead even. */
export function behind(told: readonly Told[]): { seat: Seat; by: number } | null {
  const [a, b] = pointsOf(told).map((s) => s.fooled) as [number, number];
  return a === b ? null : { seat: a < b ? 0 : 1, by: Math.abs(a - b) };
}
/** Who tells the last lie: whoever is behind, or, dead even, whoever Oo's coin has landed on. */
export const lastLiar = (turns: readonly PassTurn[], told: readonly Told[]): Seat => behind(told)?.seat ?? turns[TURNS]!.liar;
/** How often the other one may say what the last lie is: once, and once more for each lie they're ahead by. There are four things to say, so it's never sure. */
export const triesOf = (told: readonly Told[]): number => Math.min(3, 1 + (behind(told)?.by ?? 0));

/** Who has the crown, once the last lie has been told: whoever told it, if it got by. */
export function kingOf(told: readonly Told[]): Seat | null {
  const last = told[TURNS];
  return last ? ((last.fell.length ? last.liar : other(last.liar as Seat)) as Seat) : null;
}
/** And what for, where it isn't for their points. */
export function kingFor(told: readonly Told[]): string | null {
  const [last, ahead] = [told[TURNS], behind(told)];
  if (!last) return null;
  return last.fell.length ? (ahead ? "STOLEN WITH ONE LAST LIE" : "WON WITH ONE LAST LIE") : ahead ? null : "SAW THROUGH THE LAST LIE";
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

/** How many tries there are left, in words. */
export const triesLeft = (n: number): string => (n === 1 ? "One try" : `${["No", "", "Two", "Three"][n]} tries`);
/** What to think of before burning it (`SURE`), when there's more than one try. */
export const withTries = (line: string, n: number): string => (n === 1 ? line : line.replace("One try", `${n} tries`));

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
  "{} practiced that face.",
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
 * What the two of them get, the last lie's too (Oo has tossed a coin for who tells it, if they're dead even by then): sentences
 * neither has heard here before (`told`), the ones the phone's owner hasn't met on a flight first, or it
 * wouldn't be fair, but for those a flight has coming up. Never two with the same picture, or two dogs
 * run two races, nor two of the same subject close together. `before`: the game they've just had, whose
 * lines they've heard.
 */
export function dealPass(deck: Deck, how: Picking, told: ReadonlySet<string> = new Set(), before: readonly PassTurn[] = []): PassTurn[] {
  const all = deck.claims.filter((s) => hasBend(s) && inSeason(s, how.month));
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
const TENS = "thirty forty fifty sixty seventy eighty ninety".split(" ");
/** What's left of a text to tell whether two say the same, however they're spelled: "Haagen Dazs" and "Häagen-Dazs", "wolf dog" and "wolfdog", "10" and "ten". */
const bare = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    // ("$840.00" isn't "$84,000".)
    .replace(/(\d)\.0+(?!\d)/g, "$1")
    .replace(/(\d)\.(?=\d)/g, "$1 point ")
    .replace(/¢/g, " cents")
    .replace(/[\u0300-\u036f’'.,]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(a|an|the) /, "")
    .split(" ")
    .map((w) => (NUMBERS.includes(w) ? String(NUMBERS.indexOf(w)) : w))
    .join("");

const TIMES: Readonly<Record<string, number>> = { hundred: 100, thousand: 1e3, k: 1e3, grand: 1e3, million: 1e6, mil: 1e6, m: 1e6, billion: 1e9, b: 1e9 };
const SHARE: Readonly<Record<string, number>> = { half: 0.5, quarter: 0.25 };
/** Nothing that changes how much it is: "about 3,700", "nine whole days", "2640 AD". */
const FILLING = /^(over|more|than|about|around|roughly|exactly|almost|nearly|just|only|some|like|whole|full|entire|straight|year|the|and|of|ad|ce|us|dollars?|bucks?|usd)$/;
/** How much a text says it is, and of what, however that's written: "$20,000" is "20 thousand" is "20k" is "twenty thousand bucks". Null when it's no amount. */
function amountIn(text: string): { n: number; of: string } | null {
  const words = text
    .toLowerCase()
    .replace(/[“”’'$]/g, "")
    .replace(/¢/g, " cents ")
    .replace(/\ba\.d\./g, "ad")
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d)(k|mil|m|b)\b/g, "$1 $2")
    .replace(/[^\p{L}\p{N}.]+/gu, " ")
    .replace(/\.(?!\d)/g, "")
    .trim()
    .split(" ");
  let [n, now, seen] = [0, 0, false];
  const of: string[] = [];
  for (const [i, w] of words.entries()) {
    const ten = TENS.indexOf(w);
    const v = /^\d+(\.\d+)?$/.test(w) ? Number(w) : NUMBERS.includes(w) ? NUMBERS.indexOf(w) : ten >= 0 ? 30 + ten * 10 : null;
    if (v !== null) {
      // ("Nineteen sixty-eight": two halves of a year.)
      now = now >= 10 && now < 100 && v >= 10 ? now * 100 + v : now + v;
      seen = true;
    } else if (SHARE[w] && !seen) [now, seen] = [SHARE[w], true];
    // (A "k" or an "m" only counts right behind a number.)
    else if (TIMES[w] && (seen || w.length > 3)) {
      if (w === "hundred") now = (now || 1) * 100;
      else [n, now] = [n + (now || 1) * TIMES[w], 0];
      seen = true;
    } else if (/^cents?$/.test(w) && seen) now /= 100;
    else if (!FILLING.test(w) && !(ARTICLE.test(w) && i < words.length - 1)) of.push(w);
  }
  return seen ? { n: n + now, of: of.join(" ") } : null;
}
/** Whether it's as much of the same: "nine days" and "9 days", or only "9". */
const asMuch = (so: string, told: string): boolean => {
  const [a, b] = [amountIn(so), amountIn(told)];
  return a !== null && b !== null && Math.abs(a.n - b.n) < 1e-6 && (b.of === a.of || b.of === "");
};
/** A price the way the ones that are so are written: "$5", not "5 dollars". One written another way would stand out. */
function priced(s: string): string {
  const [, n, times = "", of = ""] = /^\$? ?(\d[\d.,]*)( ?(?:k|thousand|million|billion))? ?(dollars?|bucks?|cents?|¢)?$/i.exec(s) ?? [];
  return !n ? s : /^[c¢]/i.test(of) ? `${n}${times}¢` : `$${n}${times}`;
}
/** Where a place is, after its name: "Seattle, WA". */
const WHEREABOUTS = /, ?(usa?|u\.s\.(a\.)?|america|europe|england|uk|france|germany|georgia|washington|[a-z]{2})\.?$/i;
/** A period that belongs to the word it's at the end of: "D.C.", "Sammy Davis Jr." */
const SHORTENED = /(\p{L}\.\p{L}|(^|\s)(jr|sr|dr|mr|mrs|ms|st|inc|co|etc))\.$/iu;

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
  // (Two taps on the space bar put a period there, too; and nothing else in the sentence has an exclamation point. Only one that's part of the last word stays, where there isn't one coming anyway.)
  const [, said = "", ends = "", shut = ""] = /^(.*?)([\s.!?…]*)(”?)[\s.!?…]*$/u.exec(s)!;
  s = `${said}${ends.startsWith(".") && SHORTENED.test(`${said}.`) && !(close || parts[bit + 1]?.text || "").startsWith(".") ? "." : ""}${shut}`;
  // ("An an Italian", "his a hat": there's no room for a second one. And one that was dictated comes with a capital.)
  const [there, first = "", rest] = [/(\S+) $/.exec(before(parts, bit))?.[1] ?? "", ...(/^(\S+) (.+)$/.exec(s)?.slice(1) ?? [])];
  if (rest && (first.toLowerCase() === there.toLowerCase() || (ARTICLE.test(first) && TAKEN.test(there)))) s = rest;
  else if (rest && !open && ARTICLE.test(first)) s = `${first.toLowerCase()} ${rest}`;
  // (A picture says something, too.)
  if (!bare(s) && !/[^ -~]/.test(s.replace(/[“”‘’]/g, ""))) return "";
  if (so.startsWith("$")) s = priced(s);
  if (/^\$?\d{4,}$/.test(s) && /^\$|\d,\d{3}/.test(so)) s = s.replace(/\B(?=(\d{3})+$)/g, ",");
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
  const told = bare(typed) && neat(parts, bit, typed);
  const { text, same = [] } = parts[bit]!;
  return told !== "" && [text, ...same].some((so) => bare(so) === bare(told) || bare(so) === bare(told.replace(WHEREABOUTS, "")) || asMuch(so, told));
}

/** Said letter by letter, from one that starts like "eff" or "ex": "an FBI agent", "an Xbox", "an M&M". */
const SPELLED = /^(x|xl|xbox|x-?rays?|rv|mp3|m&m|mvp|mri|mma|suv|sos|snl|fbi|fda|hbo|lcd|lsd|mlb|nba|nbc|ncaa|nfl|nhl|nypd|lapd)s?\b/i;
const CAPITALS = /^[FHLMNRSX][B-DF-HJ-NP-TV-XZ\d]*\b/;
/** And the other way around: they start with a vowel, but nobody says it: "a unicorn", "a USB stick", "a one-eyed cat", "a Ouija board". */
const SILENT = /^(uni(?![dmnr])|unanim|us[eu]|us\b|usa\b|usb|uk\b|u[kr][aeiru]|ups\b|url|uv\b|uf[co]|u\b|ut[aeio]|eu|ewe|ones?\b|onesie|once|oui)/;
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

/** What was on a tile, by itself: without the quotes or the period it has in its sentence. */
export const unquoted = (text: string): string => text.replace(/^“|[.”]+$/g, "");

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

/** How a turn went, in so many words, to whoever tapped, with the points when they aren't theirs, or with what became of the crown; and early on, that there's somebody who'd like to see it, too. */
export function howItWent(liar: Hat, lie: Lie | null, found: boolean, nth: number): string {
  const who = called(liar);
  if (nth === TURNS) return !found ? `${Called(liar)} ${lie ? "lied" : "told the truth"}, and gets the crown.` : `${lie ? `You caught ${who}.` : `${Called(liar)} didn’t lie.`} The crown’s yours.`;
  const went = !found
    ? `That’s ${worthOf(false)} points for ${who}${!lie ? ", for doing nothing" : lie.own ? "’s very own lie" : ""}.`
    : !lie
      ? `${Called(liar)} didn’t lie. You knew.`
      : lie.own
        ? `You saw right through ${who}.`
        : `You caught ${who}.`;
  return nth < 2 ? `${went} Show them!` : went;
}

/** One of the lies, with a frame around it: whose it was, what it was (or that it was none), whether they got away with it, and whether that got them the crown. */
export interface Framed {
  turn: PassTurn;
  lie: Lie | null;
  sold: boolean;
  crown: boolean;
}

/**
 * What the two of them will still laugh about tomorrow, the best of it first: whatever fooled one of
 * them, whoever's idea it was, and every lie in somebody's own words, caught or not. The one that got the
 * crown goes before all, then the lies that got by, their own first, then the true stories that were
 * burned; and of two, the one by whoever hasn't got the crown.
 */
export function framed(turns: readonly PassTurn[], lies: readonly (Lie | null)[], told: readonly Told[]): Framed[] {
  const king = kingOf(told);
  return turns
    .flatMap((turn, i) => {
      const lie = lies[i];
      if (lie === undefined || !told[i]) return [];
      const sold = told[i]!.fell.length > 0;
      // (One of Oo's that was caught is nobody's shame but Oo's.)
      if (!sold && !lie?.own) return [];
      const crown = sold && i === TURNS;
      return [{ turn, lie, sold, crown, worth: (crown ? 16 : 0) + (!sold ? 0 : !lie ? 4 : lie.own ? 8 : 6) + (turn.liar === king ? 0 : 1) + i / 10 }];
    })
    .sort((x, y) => y.worth - x.worth)
    .map(({ worth: _worth, ...what }) => what);
}

/** Who told it, and what came of that. */
export function signed({ turn, lie, sold, crown }: Framed, hats: readonly [Hat, Hat]): string {
  const [who, them] = [Called(hats[turn.liar]), Called(hats[other(turn.liar)])];
  if (crown) return `${who} ${lie ? "said it" : "told the truth"}, and got the crown.`;
  return lie ? `${who} said it. ${them} ${sold ? "bought it" : "didn’t buy it"}.` : `${who} told the truth. ${them} burned it.`;
}

/** For a friend to try: the same sentence, with the same lie in it; or, where there was none, whether they'd have believed it. */
export const tryIt = ({ turn: { story }, lie }: Framed): Story => (lie ? asYours({ ...story, parts: asTold(story.parts, lie) }, lie.bit) : { ...story.of, say: mended(story.parts), troo: true, punch: story.punch });

/** Two hats to start with: the ones they had, or any two. */
export function twoHats(all: readonly Hat[], had: readonly Hat[], rand: () => number): [Hat, Hat] {
  const [a, b] = had.filter((h) => all.some((x) => x.id === h.id)).length === 2 ? had : shuffled(all, rand);
  return [a!, b!];
}
/** The next hat there is for one of them (or the one before it), past the one the other has on. */
export function nextHat(all: readonly Hat[], hats: readonly [Hat, Hat], seat: Seat, back = false): Hat {
  const at = all.findIndex((h) => h.id === hats[seat].id);
  for (let i = 1; i <= all.length; i += 1) {
    const h = all[(at + (back ? all.length - i : i)) % all.length]!;
    if (h.id !== hats[other(seat)].id) return h;
  }
  return hats[seat];
}
