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
  perfect: ["Perfect flight. Nothing got past you.", "Not one got through. The lies are holding a meeting.", "Every last one. The lies want a recount.", "Flawless. Please use this power at dinner.", "A clean sweep. The lies have asked for your name.", "All of them. Somewhere, a lie is updating its résumé.", "Perfect flight. You may now be unbearable.", "Nothing got past you. Oo checked twice.", "The lies never stood a chance. Some never stood.", "Perfect. The ship would like to frame this.", "Not a scratch. The lies are blaming each other.", "Perfect. The lies have hired a lawyer.", "You got all of them. Some of them cried.", "Spotless. The lies are telling the truth now.", "Perfect flight. Somebody check you for wires."],
  /** Every stop right, and one of The Big One's questions wrong. */
  almost: ["Every stop right. One tiny question wrong.", "That was perfect, if you squint.", "One question short of perfect. We won’t tell.", "One question from perfect. It knows what it did.", "So close to perfect that it’s a little rude.", "A perfect flight with one tiny dent.", "One question got away. It’s hiding behind the Moon."],
  /** Every stop right, and the truth bomb thrown before the last question. */
  early: ["Every stop right. You took the points and ran.", "You threw the bomb early. The planet had plans.", "Every stop right, one question politely declined.", "You skipped the last question. It’s still talking.", "You left one question hanging. It’ll always wonder.", "Every stop right, and out the door early."],
  /** One stop wrong: any; the first; The Big One. */
  one: ["One got away. It’s telling everyone.", "All but one. That one is very proud of itself.", "One slipped by. It looked so innocent.", "Just one got you. It’s having a little parade.", "One wrong. The rest went quietly.", "One got through. It didn’t even wipe its feet.", "You missed one. It has framed the moment.", "One got you. It’s already writing its memoirs.", "One got past. It’s signing autographs now.", "One got you. It sends its regards.", "You missed one. It’s told its mother.", "One escaped. We’re putting up posters."],
  shaky: ["Rough takeoff. After that, a work of art.", "You missed the first one. Then you woke up.", "One wrong, right at the start. That one was practice.", "The first one got you before your coffee did.", "A wobble at the start, then nothing but sky."],
  big: ["The Big One got away. The rest didn’t dare.", "You beat everything but The Big One. It’s gloating.", "All right, until something planet-sized came along.", "Only The Big One got away. It had a head start.", "All the small ones down. The planet’s still standing.", "The Big One won. It’s telling the other planets.", "Everything but the planet. Planets are big."],
  /** Only your own lie went wrong: Oo caught it, twice. */
  honest: ["Perfect, if only you could lie.", "Everything right but the lying. We’ll take it.", "Honest to a fault. Just the one fault.", "You can spot any lie but can’t tell one. Good.", "Perfect, except Oo can read you like a book.", "Your one mistake: a terrible poker face."],
  /** A gold star on a wrong answer; and on a right one. */
  burned: ["Your gold star burned up. It was a good star.", "We swept up what’s left of your gold star.", "A moment of silence for your gold star.", "You bet a star. The house says thank you.", "Your star went out with a bang. A small one.", "That gold star believed in you. So do we.", "Your gold star is a very nice smudge now."],
  paid: ["That gold star knew exactly where to sit.", "That star never doubted you. Or so it says.", "Your gold star made it home. Not all do.", "Your gold star paid off. It wants a cut.", "The star was right about you.", "Gold star, right answer. Frame it."],
  /** Oo asked, and it bluffed: believed, or not. */
  fooled: ["Oo lied, and you bought it. Oo feels great.", "Never take directions from a logo.", "You trusted Oo. Oo is sorry. Oo is also laughing.", "Oo told you wrong, with such nice eyes.", "Oo bluffed. Oo has been smiling ever since."],
  onto: ["You caught Oo lying. Oo needed that.", "Oo lied to your face. Your face knew.", "Oo tried to fool you. Oo tried so hard.", "You didn’t fall for Oo. Oo is a little hurt.", "Oo’s bluff went nowhere. Oo went quiet."],
  /** Oo asked if you were sure: you switched away from a right answer; or you stuck to one. */
  folded: ["You had one right, until Oo asked.", "You sure? You were, and then you weren’t.", "Oo asked one question. One good answer, gone.", "You had it right the first time. So did Oo.", "First answers: 1. Second thoughts: 0.", "You were right. Then you were polite."],
  unmoved: ["You sure? You sure were.", "Oo asked if you were sure. You were.", "Oo blinked first.", "Oo asked if you were sure. You didn’t even look up."],
  /** A Time Warp, to the very year. */
  year: ["You hit a year on the nose. Suspicious.", "The exact year. We’re checking your garage.", "You named the exact year. That’s unsettling.", "The exact year! Were you there? Blink twice.", "You hit the year dead on. Historians hate this."],
  /** Out to get even with what fooled you (`payback`): with all of it, with most, or hardly. */
  even: ["Every one paid back. Remind me not to cross you.", "All even now. The lies are sending flowers.", "Debts paid. The lies would like to be friends.", "You got every one back. The lies have moved out.", "All of them paid back. One even apologized."],
  settled: ["Mostly paid back. The rest are sweating.", "You remembered. They were hoping you wouldn’t.", "Most scores settled. A few lies moved away.", "Most of them remember you now. Good.", "Old lies, new results. Mostly."],
  owed: ["They got you twice. They’re printing T-shirts.", "Same lies, second win. They’re insufferable now.", "Revenge is a dish best served again.", "They saw you coming. They’ll see you again.", "Round two goes to the lies. There’s a round three."],
  /** What you did with what's different on that day's planet (`dayWay`): both stars on right answers, both Big Ones, both years; every light on where it starts dark; and what you asked Oo, or never did. */
  both: ["Both stars made it home. They brought souvenirs.", "Two gold stars, two right. Somebody’s showing off.", "Two stars out, two back. Saturn jingled its rings."],
  twice: ["Two Big Ones, both down. Thor needs a minute.", "Lightning struck twice. Both times it was you.", "Two planets down. Please leave some for tomorrow."],
  clock: ["Two Time Warps, two hits. Whose watch is that?", "Both years found. Your watch is smoking.", "You got both years. History wants its seat back."],
  dawn: ["It was dark when you got here. Nice work.", "You left every light on. On the Moon.", "The Moon called. It can see its feet now.", "Somebody finally found the light switch.", "Every light on. The Moon looks ten years younger."],
  chatty: ["You asked Oo everything but its shoe size.", "You and Oo should have a radio show.", "You asked so much that Oo needs a nap."],
  unasked: ["Oo couldn’t lie all day, and you never asked.", "You never asked Oo. It was dying to tell you.", "A whole day of honest Oo, and nobody asked.", "Oo told the truth all day. Mostly to itself.", "You didn’t ask Oo a thing. It’s fine. It’s fine."],
  untold: ["You never asked Oo. Its best lies went to waste.", "Oo had lies ready all day. You took none.", "Oo practiced those lies all week. Nobody asked."],
  /** How many lights were on. */
  three: ["All three lights on. Smooth landing.", "Three lights, no dents. Smooth landing.", "You lit up the whole runway.", "Every light on. Somebody pay the power bill.", "All three lights. The moths are thrilled.", "Lit up like a birthday cake. Nice landing.", "Three for three on the lights. Show-off.", "Every light on. They can see you from Ohio."],
  two: ["Strong flight. The lies are nervous.", "Good flying. The lies may need better costumes.", "The lies are checking where the exits are.", "Solid. Somewhere, a rumor just sat down.", "Nicely flown. A few lies are rethinking their careers.", "Good flight. The lies say they were never there.", "The lies came prepared. So did you.", "Not bad. A rumor somewhere is changing its name.", "Two lights on, one hand on the wheel. Fine flying."],
  bumpy: ["A bumpy ride, and you landed it.", "One light left. That still counts as flying.", "Bumpy! But all your pieces are here.", "One light, zero panic. Nicely landed.", "Held together by one light and good looks.", "That was closer than Oo likes.", "One light on, like a very cool submarine.", "A little turbulence. The peanuts are everywhere.", "You landed it. Nobody saw the middle part.", "One light left, and it’s very proud."],
  dark: ["The lies flew well today. Now you know their moves.", "You crashed, but you crashed informed.", "That wasn’t a crash. It was a surprise landing.", "The ship’s a mess. Your brain is fuller.", "The stories won. To be fair, they cheated.", "Everybody walked away, and knows more now.", "The ship will buff out. Probably.", "Lights out, but what an entrance.", "The lies had a great day. You had a great story.", "Crash-landed. The snack cart made it.", "You lost the lights and found some facts."],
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

/** What there is to say of what's different on that day's planet: what you did with it, or that you left it alone. */
function dayWay(run: Run): Way | null {
  const all = (kind: "boss" | "warp") => {
    const of = run.marks.filter((m) => m.kind === kind);
    return of.length > 1 && of.every((m) => m.ok);
  };
  // (On a free flight there it isn't that day.)
  const quiet = run.mode === "daily" && run.tips.length > 0 && !run.asked.length;
  if (run.planet === "saturn") return run.starred.length > 1 && run.starred.every((i) => run.marks[i]?.ok) ? "both" : null;
  if (run.planet === "jupiter") return all("boss") ? "twice" : null;
  if (run.planet === "mercury") return all("warp") ? "clock" : null;
  if (run.planet === "moon") return spheresLit(run) === run.lit.length ? "dawn" : null;
  if (run.planet === "sun") return run.asked.length > 1 ? "chatty" : null;
  if (run.planet === "mars") return quiet ? "unasked" : null;
  return run.planet === "venus" && quiet ? "untold" : null;
}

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
  const day = dayWay(run);
  if (day) ways.push(day);
  // (Good news only where there isn't much else to say.)
  if (!ways.length || (day && ways.length === 1)) {
    if (starred.length && day !== "both") ways.push("paid");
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
