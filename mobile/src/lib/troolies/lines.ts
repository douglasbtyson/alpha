/**
 * What comes down as a stop is answered: a stamp (in the raised lettering, so in capitals and short),
 * and a word on it. Many of each, said in turn (`nextOf`), so none comes back before the others have
 * had theirs. They're about the lie or the truth, never about you being wrong, and never claim anything
 * the game doesn't know, such as how many people it fools. No React Native imports, so it is unit-tested.
 */

export const LINES = {
  /** Troo or Lie, right. */
  right: ["NAILED IT", "GOOD CALL", "GOT IT", "BULLSEYE", "SPOT ON", "SMOOTH", "CLEAN SHOT"],
  /** The same, when Oo had told you. */
  helped: ["THANKS, OO", "TEAMWORK", "GOOD TIP"],
  /** You believed a lie. */
  fell: ["GOT YOU", "FOOLED YOU", "BAMBOOZLED", "GOTCHA", "HOODWINKED", "SNEAKY, HUH?", "IT’S A TRAP"],
  /** You doubted a truth. */
  doubted: ["NO, REALLY", "BELIEVE IT", "WHOOPS", "IT’S REAL", "WEIRD, HUH?", "SURPRISE!", "OH, BUT YES"],
  /** After "It's a lie.", when you caught it. */
  caught: ["Sharp eyes.", "Nice try, lie.", "Caught it mid-air.", "Nothing gets past you.", "One less out there.", "Down it goes.", "It never stood a chance.", "Smelled it a mile off.", "Return to sender.", "Didn’t even blink.", "So long, lie."],
  /** After "It's troo.", when you knew it. */
  knew: ["Odd, and you knew it.", "Truth is weirder.", "Good instincts.", "Strange, but there it is.", "You can’t make it up.", "Weird world. Good eye.", "Stranger than fiction.", "And you didn’t flinch.", "Reality, showing off.", "It had us going, too.", "Believe it. You did."],
  /** Pop the Lie: the lie, popped; and one of the true ones, popped. */
  popped: ["POPPED IT", "FOUND IT", "BURST IT", "LIE DOWN", "THERE IT IS"],
  missed: ["GOT YOU", "IT HID WELL", "SLIPPED BY", "WRONG BUBBLE", "SO SNEAKY"],
  /** Time Warp, to the very year. */
  exact: ["The exact year!", "To the very year!", "Were you there?!"],
  /** Ballpark: on the nose; near enough. What's called after a first shot that missed: which way, and with a long way to go. */
  nose: ["On the nose!", "Dead on!", "Did you count them?!"],
  park: ["In the ballpark!", "Near enough!", "Good eye!"],
  higher: ["Think bigger.", "Keep going.", "More than that."],
  wayHigher: ["Not even close.", "Way, way up.", "Dream bigger."],
  lower: ["Easy there.", "Back it up.", "Fewer than that."],
  wayLower: ["Come back down.", "Let’s not get carried away.", "Whoa. Way down."],
  /** The Big One. */
  solved: ["SOLVED", "CRACKED IT", "CASE CLOSED"],
  away: ["GOT AWAY", "IT ESCAPED", "FLEW OFF"],
} as const satisfies Record<string, readonly string[]>;

export type LineKind = keyof typeof LINES;

const turns = new Map<LineKind, number>();

/** The next line of its kind: they start somewhere in the list each time the app does, and then take turns. */
export function nextOf(kind: LineKind, rand: () => number = Math.random): string {
  const list: readonly string[] = LINES[kind];
  const n = turns.get(kind) ?? Math.floor(rand() * list.length);
  turns.set(kind, n + 1);
  return list[n % list.length]!;
}

/** What comes down on a Troo or Lie: the star, a rematch and what Oo told you (`asked`) have stamps of their own. */
export function stampFor({ ok, troo, golden, rematch, asked }: { ok: boolean; troo: boolean; golden: boolean; rematch: boolean; asked: { bluff: boolean } | null }): string {
  if (!ok) return rematch ? "AGAIN?!" : asked?.bluff ? "BLUFFED!" : nextOf(troo ? "doubted" : "fell");
  if (asked) return asked.bluff ? "CALLED IT" : nextOf("helped");
  return rematch ? "REVENGE" : golden ? "PURE GOLD" : nextOf("right");
}

/** What the claim was, said plainly. */
export const truthOf = (troo: boolean) => (troo ? "It’s troo." : "It’s a lie.");
