/**
 * What's said as a flight lands: one dry line, true of that very flight (the one that got away, a star
 * that burned, Oo's lie you bought), or else of the lights it landed with. They take turns by how many
 * flights you've landed, so the same one is never back within days. It teases the lies and the ship, and
 * never scolds. No React Native imports, so it is unit-tested.
 */
import { occasionOn } from "./calendar";
import { perfect, spheresLit, type Run } from "./game";

export const LANDINGS = {
  /** Nothing at all got past. */
  perfect: ["Perfect flight. Nothing got past you.", "Not one got through. The lies are holding a meeting.", "Every last one. The lies want a recount.", "Flawless. Please use this power at dinner.", "A clean sweep. The lies have asked for your name.", "All of them. Somewhere, a lie is updating its résumé.", "Perfect flight. You may now be unbearable.", "Nothing got past you. Oo checked twice.", "The lies never stood a chance. Some never stood.", "Perfect. The ship would like to frame this."],
  /** Every stop right, and one of The Big One's questions wrong. */
  almost: ["Every stop right. One tiny question wrong.", "That was perfect, if you squint.", "One question short of perfect. We won’t tell.", "One question from perfect. It knows what it did."],
  /** Every stop right, and the truth bomb thrown before the last question. */
  early: ["Every stop right. You took the points and ran.", "You threw the bomb early. The planet had plans.", "Every stop right, one question politely declined.", "You skipped the last question. It’s still talking."],
  /** One stop wrong: any; the first; The Big One. */
  one: ["One got away. It’s telling everyone.", "All but one. That one is very proud of itself.", "One slipped by. It looked so innocent.", "Just one got you. It’s having a little parade.", "One wrong. The rest went quietly.", "One got through. It didn’t even wipe its feet.", "You missed one. It has framed the moment."],
  shaky: ["Rough takeoff. After that, a work of art.", "You missed the first one. Then you woke up.", "One wrong, right at the start. That one was practice."],
  big: ["The Big One got away. The rest didn’t dare.", "You beat everything but The Big One. It’s gloating.", "All right, until something planet-sized came along.", "Only The Big One got away. It had a head start."],
  /** Only your own lie went wrong: Oo caught it, twice. */
  honest: ["Perfect, if only you could lie.", "Everything right but the lying. We’ll take it.", "Honest to a fault. Just the one fault.", "You can spot any lie but can’t tell one. Good."],
  /** A gold star on a wrong answer; and on a right one. */
  burned: ["Your gold star burned up. It was a good star.", "We swept up what’s left of your gold star.", "A moment of silence for your gold star.", "You bet a star. The house says thank you."],
  paid: ["That gold star knew exactly where to sit.", "That star never doubted you. Or so it says.", "Your gold star made it home. Not all do."],
  /** Oo asked, and it bluffed: believed, or not. */
  fooled: ["Oo lied, and you bought it. Oo feels great.", "Never take directions from a logo.", "You trusted Oo. Oo is sorry. Oo is also laughing."],
  onto: ["You caught Oo lying. Oo needed that.", "Oo lied to your face. Your face knew."],
  /** Oo asked if you were sure: you switched away from a right answer; or you stuck to one. */
  folded: ["You had one right, until Oo asked.", "You sure? You were, and then you weren’t.", "Oo asked one question. One good answer, gone.", "You had it right the first time. So did Oo."],
  unmoved: ["You sure? You sure were.", "Oo asked if you were sure. You were."],
  /** A Time Warp, to the very year. */
  year: ["You hit a year on the nose. Suspicious.", "The exact year. We’re checking your garage.", "You named the exact year. That’s unsettling."],
  /** Out to get even with what fooled you (`payback`): with all of it, with most, or hardly. */
  even: ["Every one paid back. Remind me not to cross you.", "All even now. The lies are sending flowers.", "Debts paid. The lies would like to be friends."],
  settled: ["Mostly paid back. The rest are sweating.", "You remembered. They were hoping you wouldn’t.", "Most scores settled. A few lies moved away."],
  owed: ["They got you twice. They’re printing T-shirts.", "Same lies, second win. They’re insufferable now.", "Revenge is a dish best served again."],
  /** How many lights were on. */
  three: ["All three lights on. Smooth landing.", "Three lights, no dents. Smooth landing.", "You lit up the whole runway.", "Every light on. Somebody pay the power bill."],
  two: ["Strong flight. The lies are nervous.", "Good flying. The lies may need better costumes.", "The lies are checking where the exits are.", "Solid. Somewhere, a rumor just sat down.", "Nicely flown. A few lies are rethinking their careers."],
  bumpy: ["A bumpy ride, and you landed it.", "One light left. That still counts as flying.", "Bumpy! But all your pieces are here.", "One light, zero panic. Nicely landed.", "Held together by one light and good looks.", "That was closer than Oo likes."],
  dark: ["The lies flew well today. Now you know their moves.", "You crashed, but you crashed informed.", "That wasn’t a crash. It was a surprise landing.", "The ship’s a mess. Your brain is fuller.", "The stories won. To be fair, they cheated.", "Everybody walked away, and knows more now.", "The ship will buff out. Probably."],
} as const satisfies Record<string, readonly string[]>;

/** A few days have one of their own (month and day), for any flight but a perfect one. */
export const DAY_LANDINGS: Readonly<Record<string, string>> = {
  "01-01": "First flight of the year. A few hundred to go.",
  "02-02": "Haven’t we landed this one before?",
  "07-04": "The fireworks are for you. Mostly.",
  "10-31": "The lies can take their costumes off now.",
  "12-24": "Landed. Careful, there’s other traffic tonight.",
  "12-31": "Last flight of the year. Oo demands a nap.",
};

type Way = keyof typeof LANDINGS;

/** What's true of a flight that's worth a line: the most telling, or how many lights it landed with. */
export function waysOf(run: Run): Way[] {
  const lit = spheresLit(run);
  if (run.payback) {
    const right = run.marks.filter((m) => m.ok).length;
    return [right === run.marks.length ? "even" : right * 2 >= run.marks.length ? "settled" : "owed"];
  }
  if (perfect(run)) return ["perfect"];
  if (lit === 0) return ["dark"];
  const ways: Way[] = [];
  const wrong = run.marks.flatMap((m, i) => (m.ok ? [] : [i]));
  if (!wrong.length) ways.push(run.marks.some((m) => m.early) ? "early" : "almost");
  if (wrong.length === 1) ways.push(run.marks[wrong[0]!]!.kind === "boss" ? "big" : run.marks[wrong[0]!]!.kind === "bend" ? "honest" : wrong[0] === 0 ? "shaky" : "one");
  const starred = run.starred.flatMap((i) => run.marks[i] ?? []);
  if (starred.some((m) => !m.ok)) ways.push("burned");
  const bluffs = run.asked.flatMap((i) => (run.tips.some((t) => t.at === i && t.bluff) ? (run.marks[i] ?? []) : []));
  if (bluffs.some((m) => !m.ok)) ways.push("fooled");
  if (run.marks.some((m) => m.stuck === false && !m.ok)) ways.push("folded");
  // (Good news only where there isn't much else to say.)
  if (!ways.length) {
    if (starred.length) ways.push("paid");
    if (bluffs.length) ways.push("onto");
    if (run.marks.some((m) => m.stuck && m.ok)) ways.push("unmoved");
    if (run.marks.some((m) => m.kind === "warp" && m.off === 0)) ways.push("year");
  }
  return ways.length ? ways : [lit === 3 ? "three" : lit === 2 ? "two" : "bumpy"];
}

/** One line on how a flight went, your `nth`. */
export function landingLine(run: Run, nth: number): string {
  const ways = waysOf(run);
  const own = run.mode === "daily" && ways[0] !== "perfect" && (DAY_LANDINGS[run.day.slice(5)] ?? occasionOn(run.day)?.lands);
  if (own) return own;
  const lines = LANDINGS[ways[nth % ways.length]!];
  return lines[nth % lines.length]!;
}

/** "1st", "2nd", "3rd", "11th". */
export function nthOf(n: number): string {
  const end = n % 100 > 10 && n % 100 < 14 ? 0 : n % 10;
  return `${n}${end === 1 ? "st" : end === 2 ? "nd" : end === 3 ? "rd" : "th"}`;
}
