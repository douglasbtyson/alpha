/**
 * What comes down as a stop is answered: a stamp (in the raised lettering, so in capitals and short),
 * and a word on it. Many of each, said in turn (`nextOf`), so none comes back before the others have
 * had theirs. They're about the lie or the truth, never about you being wrong, and never claim anything
 * the game doesn't know, such as how many people it fools. No React Native imports, so it is unit-tested.
 */
import { occasionOn } from "./calendar";
import type { PlanetId } from "./days";

export const LINES = {
  /** Troo or Lie, right. */
  right: ["NAILED IT", "GOOD CALL", "LOOK AT YOU", "BULLSEYE", "SPOT ON", "NO NOTES", "SMOOTH", "SHOW-OFF", "CLEAN SHOT", "EAGLE EYE", "GOT IT", "LIKE A PRO", "CHEF’S KISS", "BINGO", "SWISH", "TEXTBOOK", "HOLE IN ONE", "CASE CLOSED", "ON THE MONEY", "TAKE A BOW", "STILL GOT IT"],
  /** The same, when Oo had told you. */
  helped: ["THANKS, OO", "TEAMWORK", "GOOD TIP", "INSIDE JOB", "OO WAS RIGHT", "PHONE A LOGO", "CREDIT TO OO"],
  /** You believed a lie. */
  fell: ["GOT YOU", "FOOLED YOU", "BAMBOOZLED", "SMOOTH LIAR", "GOTCHA", "HOODWINKED", "FAKED OUT", "SNEAKY, HUH?", "NICE BAIT", "IT’S A TRAP", "IF ONLY"],
  /** You doubted a truth. */
  doubted: ["NO, REALLY", "BELIEVE IT", "PINKY SWEAR", "WHOOPS", "IT’S REAL", "NO JOKE", "WEIRD, HUH?", "SURPRISE!", "WE CHECKED", "OH, BUT YES", "SWEAR TO OO", "HONEST!"],
  /** What Oo says as a fishy post comes in, once you know how it goes. */
  sniff: ["Something smells. Three things, actually.", "I almost shared this. Show me why not.", "Sniff around. There are three.", "Somebody’s trying something. Find all 3.", "Three bits of this give it away.", "My cousin believed this one. Find all 3."],
  /** What it says to a tap on what the rumor's about, in the picture: that costs nothing, and it's the first thing anybody taps. */
  star: ["Everybody taps that one. It’s free.", "That’s the star of the show. Look around it.", "That’s the rumor itself. What’s off around it?", "Famous, but not one of the three."],
  /** All three, without a wrong tap. */
  clean: ["Not one wrong tap.", "Three for three.", "You didn’t miss a bit.", "Straight to all three."],
  /** A fishy post, seen through, or not. */
  hooked: ["NICE CATCH", "REELED IN", "GOOD NOSE", "SNIFFED OUT", "IN THE NET", "LANDED IT", "NOT BITING", "WHAT A HAUL"],
  escaped: ["IT GOT AWAY", "OFF IT SWIMS", "SWALLOWED IT", "HOOK AND ALL", "TOOK THE BAIT"],
  /** Tall Tale: every lie in it caught; all of it so, and believed; a lie that got by; and too many of its true lines called one. Then what Oo has to say about each. */
  heckled: ["LIAR, LIAR", "BUSTED, OO", "PANTS ON FIRE", "SHARP EARS", "NICE TRY, OO", "OBJECTION!", "LIE DETECTOR"],
  trueStory: ["ALL TRUE", "EVERY WORD", "TRUE STORY", "GOOD FAITH"],
  spun: ["YOU BOUGHT IT", "SPELLBOUND", "NICE STORY", "SMOOTH TALK", "TALL, HUH?"],
  wolf: ["CRIED WOLF", "TOUGH CROWD", "SO SUSPICIOUS", "HECKLER!"],
  heckledOo: ["Everybody’s a critic.", "I was doing so well.", "It sounded better my way.", "You were supposed to nod.", "Next time, bring snacks.", "I blame the smoke.", "That was my best material."],
  trueStoryOo: ["See? I’m an open book.", "I can do that, you know.", "Every word. Tell a friend.", "I ran out of lies."],
  spunOo: ["I’m a natural.", "You leaned right in.", "It’s the fire. It’s cozy.", "And you looked so sure."],
  wolfOo: ["I was telling the TRUTH.", "My feelings. Ow.", "I had one honest night.", "I swear on this log."],
  /** What Oo says to a dull bit that's wrong, on the day it can't lie: on any other it swears it was there. */
  unsworn: ["I’d swear to it. Not today, though.", "Any other day, I’d say I was there.", "I can’t back you up on Troosday.", "I’d love to nod. I can’t.", "Ask me tomorrow. I’ll say yes."],
  /** A story that's twisted: one you haven't heard, and one you have, since when ("Dec 28"). Turned right, and what Oo says about it. (What the card says under the stamp when the dull bit held out to the end is in bend.ts.) */
  unheard: ["True story. Somebody sat on it.", "It happened. Just not like this.", "It came out of a group chat.", "Three facts got lost in the mail.", "An uncle has been at this one.", "Left out in the sun too long."],
  since: ["It was fine on {day}. Look at it now.", "An uncle got hold of it after {day}.", "This made sense on {day}.", "In a group chat since {day}.", "Last seen in one piece: {day}.", "Somebody’s been at it since {day}."],
  untwisted: ["UNTWISTED", "PLOT UNTWIST", "SAFECRACKER", "IRONED OUT", "OPEN SESAME", "AS IT WAS", "TOLD STRAIGHT", "CLICK, CLACK", "BACK IN SHAPE", "NO MORE KNOTS"],
  atOnce: ["Every bit, first try.", "All three at once.", "Were you there?", "First try. Suspicious.", "Did you read its mail?", "No warm-up needed."],
  turnByTurn: ["Click by click.", "It put up a fight.", "It came around.", "It took some turning.", "You wore it down.", "It ran out of lies.", "It gave in eventually."],
  untwistedOo: ["You’ve got the touch.", "Now do my garage door.", "My diary has the same lock.", "I’d have used a crowbar.", "Nice hands. I never got any.", "Do my headphones next.", "I tried my birthday.", "Somebody call the bank.", "I was holding my breath."],
  /** And one that wouldn't open. */
  jammed: ["STILL TWISTED", "JAMMED", "WRONG TURN", "IN A KNOT", "PRETZEL"],
  retold: ["That’s how rumors start.", "Retelling does that.", "And now it’s loose.", "It did sound right."],
  jammedOo: ["I liked it better twisted.", "Somebody will believe it.", "Next time, try oil.", "I’d have shared it.", "That story’s seen things."],
  /** Your gold star was on it; and a word on one that burned. */
  golden: ["PURE GOLD", "SOLID GOLD", "STRUCK GOLD", "STAR POWER", "JACKPOT", "WORTH IT", "SHINY", "GOLD RUSH", "GOLDEN TOUCH", "CHA-CHING", "GOOD AS GOLD", "GOLD MEDAL", "BLING"],
  toasted: ["Bye, star.", "So long, star.", "One star, well done.", "Twinkle no more.", "That star had dreams."],
  /** A rematch won, and what Oo says of a truth you hadn't believed, or a lie you had; and one lost again. */
  revenge: ["REVENGE", "PAYBACK", "WE’RE EVEN", "ALL SQUARE", "NOT TWICE", "NOT TODAY"],
  forgiven: ["It forgives you.", "No hard feelings.", "You two are good now.", "It knew you’d be back.", "Friends at last."],
  settled: ["It had this coming.", "It thought you’d forget.", "It won’t call again.", "Fooled you once. Once.", "That’s one apiece."],
  again: ["AGAIN?!", "TWICE NOW", "NOT AGAIN", "OH, COME ON", "BEST OF 5?"],
  /** Oo had bluffed: seen through, or not. */
  onto: ["CALLED IT", "BUSTED, OO", "NICE TRY, OO", "SAW THAT", "NO SALE"],
  tricked: ["BLUFFED!", "OO GOT YOU", "PRANKED", "TRUST ISSUES"],
  /** After "It's a lie.", when you caught it. */
  caught: ["Sharp eyes.", "Nice try, lie.", "Caught it mid-air.", "Nothing gets past you.", "One less out there.", "Down it goes.", "It never stood a chance.", "Smelled it a mile off.", "Return to sender.", "Didn’t even blink.", "So long, lie.", "Pants: on fire.", "Blocked and reported.", "Not on your watch.", "It had one job.", "Straight to spam.", "Somebody’s uncle sighed.", "Unsubscribed."],
  /** After "It's troo.", when you knew it. */
  knew: ["Odd, and you knew it.", "Truth is weirder.", "Good instincts.", "Strange, but there it is.", "You can’t make it up.", "Weird world. Good eye.", "Stranger than fiction.", "And you didn’t flinch.", "Reality, showing off.", "It had us going, too.", "Believe it. You did.", "Sounds fake. Isn’t.", "Reality needs an editor.", "Earth does this a lot.", "Tell someone at dinner.", "Nobody would write that.", "The universe gets bored."],
  /** What Oo swears by when it's asked, true or not. */
  oath: ["Would I lie to you?", "Cross my goggles.", "Trust the logo.", "99% sure. Ish.", "Look at this face.", "I read it online.", "Pinky swear."],
  /** What it says once the claim is answered: its bluff was called, or wasn't, and how to tell a bluff is only ever let slip here; it had told the truth, and was believed, or wasn't. */
  called: ["How did you know? My eyes?", "Caught me peeking, huh?", "I need sunglasses.", "My eyes gave it away?"],
  bluffed: ["Never trust shifty eyes.", "My eyes tried to warn you.", "Next time, watch my eyes.", "I couldn’t even look at you."],
  honest: ["See? I can be honest.", "I know things.", "Half of that was me.", "You’re welcome.", "I’m as surprised as you are.", "I had it written on my hand."],
  ignored: ["I looked right at you!", "And after I told you.", "I even whispered.", "Nobody listens to a logo."],
  /**
   * "You sure?" is all Oo asks as it stops your answer at the portal, and it asks the same whether you're right or
   * not. Then a stamp, and what it has to say for itself: you stuck to a right answer, or to a wrong one;
   * you switched to the right one, or away from it. (All of it is so, or it couldn't be said on Troosday.)
   */
  doubt: ["You sure?", "Really?", "Final answer?", "That one?", "Is it, though?", "Hmm. You sure?", "Positive?", "Wait. That one?"],
  /** The same, with your gold star on it. */
  doubtStar: ["Star and all?", "A whole star?", "Gold? On that?", "With your star?", "Your star, huh?"],
  /** A word on the card: you stuck to it, or you switched, and either way you were right. */
  firm: ["You said so. Twice.", "Same answer. Same smile.", "Not one wobble.", "Asked twice, right twice.", "Said it. Meant it.", "Didn’t move an inch.", "Right, and still right.", "Sure, and sure again."],
  turned: ["Second thoughts win.", "Good U-turn.", "Changed your mind. Phew."],
  unmoved: ["DIDN’T BLINK", "ROCK SOLID", "STOOD FIRM", "UNSHAKEN", "ICE COLD", "NOT A TWITCH", "DUG IN", "STONE COLD"],
  unmovedOo: ["Fine. You knew.", "And I asked so nicely.", "OK, you’re good.", "You’re no fun.", "It was worth a try.", "I had to check.", "My best stare, wasted.", "So that’s a yes."],
  stubborn: ["SO SURE", "SURE, HUH?", "TOO SURE"],
  stubbornOo: ["I did ask.", "Sure isn’t always right.", "So sure. So wrong.", "You had a second chance."],
  rescued: ["NICE SAVE", "CLOSE CALL", "PHEW", "GOOD SWITCH"],
  rescuedOo: ["Good thing I asked.", "Doubt looks good on you.", "See? I can be useful.", "You’re welcome."],
  folded: ["YOU FOLDED", "YOU BLINKED", "MIND GAMES", "PSYCHED OUT"],
  foldedOo: ["I’d have asked either way.", "All I did was ask.", "You had it!", "Made you blink."],
  /**
   * What Oo says on every answer card of a day that's about Oo, once you're right, or wrong: on Lie-day it
   * only lies, so not a word of it is true (it says it never winks, winking); on Troosday it can't, so all
   * of it is. And with every light out: still in the dark, or with one just back on.
   */
  liesRight: ["I never wink.", "Wrong. So, so wrong.", "We’ve never met.", "I’m a duck, by the way.", "You’re terrible at this.", "My knees are killing me.", "I’m very tall in person.", "I slept through that.", "This is my serious face.", "I’m a real doctor.", "I went to college in Ohio.", "I’m not impressed. At all."],
  liesWrong: ["Correct! Genius!", "You got it. Trust me.", "Best guess I’ve ever seen.", "Exactly what I’d have said.", "I’m not laughing.", "That’s what I had, too."],
  truthsRight: ["You got it. I can’t lie.", "I have no knees. It’s fine.", "I’m mostly two circles.", "I was staring. Sorry.", "This is my only face.", "I live in a settings menu.", "I’ve never paid for gas.", "I’d smile, but no mouth.", "I wink when I’m happy.", "I’ve never met a duck."],
  truthsWrong: ["I wanted to warn you.", "I saw it coming. Sorry.", "I can’t say you got it.", "I still like you. Really.", "That was wrong. I can’t lie.", "I winced. You saw it."],
  dark: ["Did you hear that?", "Is that your elbow?", "I can’t see my own nose.", "Hello? Anyone?", "I’m not scared. You are.", "Who’s breathing?"],
  light: ["Oh, there you are.", "I wasn’t scared. Much.", "So that’s your face.", "Ahh. Much better."],
  /** Pop the Lie: the lie, popped; and one of the true ones, popped. */
  popped: ["POPPED IT", "FOUND IT", "KABLOOEY", "BURST IT", "LIE DOWN", "ZAPPED", "THERE IT IS", "NICE AIM", "TOAST"],
  missed: ["GOT YOU", "IT HID WELL", "BOUNCED OFF", "SLIPPED BY", "WRONG BUBBLE", "POOR TRUTH", "SO SNEAKY", "BOINK"],
  /** Fix the Fib: found on the first tap, or the second; a word on each; and both taps on true bits. */
  fixed: ["FIXED IT", "ALL BETTER", "NICE EDIT", "SHARP EYES", "GOOD AS TRUE", "RED PEN!", "CAUGHT IT", "NO MORE FIB"],
  mended: ["FIXED IT", "ALL BETTER", "GOT THERE", "PATCHED UP", "GOOD AS TRUE"],
  first: ["First try!", "Straight to it.", "Out of a whole lineup.", "You read the fine print.", "Never even blinked.", "Truth, restored."],
  second: ["Second tap, still counts.", "Took a detour. Got there.", "Fixed on the rebound."],
  unfixed: ["IT HID WELL", "SLY FIB", "SLIPPED BY", "SO SNEAKY", "SMOOTH ONE", "BLENDED IN"],
  /** Your Turn to Lie: Oo bought it, at once or on the second try; or it caught you both times. And what Oo says for itself on the card, not a word of it true. */
  sold: ["FOOLED OO", "SOLD!", "POKER FACE", "SILVER TONGUE", "SO CONVINCING", "SLICK", "WHAT A FIBBER"],
  resold: ["FOOLED OO", "SOLD!", "NICE RECOVERY", "SECOND WIND"],
  busted: ["BUSTED", "OO SAW THAT", "HONEST FACE", "TOO HONEST"],
  duped: ["I knew the whole time.", "I was being polite.", "I let you have that.", "I was only half listening."],
  smug: ["I took a lucky guess.", "You almost had me.", "I barely noticed.", "I’ve never lied to YOU."],
  /** Chicken or Egg: yours hatched first; or the other one did. */
  hatched: ["GOOD EGG", "EGG-CELLENT", "EGG-ZACTLY", "SUNNY SIDE UP", "NO YOLK", "EGG-SPERT", "GOLDEN EGG"],
  scrambled: ["SCRAMBLED", "BAD EGG", "OVER EASY", "YOLK’S ON YOU", "SHELL SHOCK", "HARD-BOILED", "SOFT-BOILED"],
  /** Time Warp, to the very year. */
  exact: ["The exact year!", "Do you own a DeLorean?", "To the very year!", "Were you there?!", "Time traveler!", "You were there. Admit it.", "Right on the year!"],
  /** Ballpark: on the nose; near enough. What's called after a first shot that missed: which way, and with a long way to go. */
  nose: ["On the nose!", "Suspiciously good!", "Dead on!", "Did you count them?!", "Nailed it!", "Psychic. Or a robot.", "Who told you?!"],
  park: ["In the ballpark!", "Near enough!", "Good eye!", "Close enough!", "Not bad at all!", "Same zip code!", "Close enough to wave!"],
  higher: ["Think bigger.", "Keep going.", "More than that.", "Don’t be shy.", "Aim higher."],
  wayHigher: ["Not even close.", "Way, way up.", "Dream bigger.", "Add some zeros.", "Think ridiculous."],
  lower: ["Easy there.", "Back it up.", "Fewer than that.", "Trim it a bit.", "Cool your jets."],
  wayLower: ["Come back down.", "Let’s not get carried away.", "Whoa. Way down.", "Lose some zeros.", "Somebody got excited."],
  /** Time Warp: the same, for a year. (Never about what the real year was like: they don't know it.) */
  later: ["Newer than that.", "Not that old.", "Keep it moving.", "A bit less dust.", "Come toward me."],
  wayLater: ["You overslept.", "That’s ancient. This isn’t.", "Wrong century of socks.", "Put the quill down.", "Wake up. It’s later."],
  earlier: ["Older than that.", "Rewind a little.", "A bit more dust.", "Go back a ways.", "Before that."],
  wayEarlier: ["Ask a grandparent.", "Rewind. Keep rewinding.", "Blow the dust off.", "Way back. Pack a lunch.", "Older than your excuses."],
  /** The Big One: about the planet, never its story, which may be true, or still a mystery. */
  solved: ["CRACKED IT", "KABOOM", "DIRECT HIT", "BIG ONE DOWN", "WHAT A SHOT", "SMITHEREENS", "STARDUST", "DOWN IT GOES", "WIDE OPEN", "OFF THE MAP", "NICE THROW", "TO PIECES", "CRUMBLED", "CLEAN HIT"],
  away: ["GOT AWAY", "IT ESCAPED", "FLEW OFF", "SLIPPERY ONE", "NEXT TIME", "BYE, PLANET", "IT’S LOOSE"],
  /**
   * How it went, with what it paid right after it. All three in its first round has a line of each story's
   * own (`won`), but for one from the week's news, which has one of these; in its second, these: cracked
   * both times, or only now. The bomb thrown without the last question; the last question wrong, with the
   * bomb in hand; got away; and saved by the last throw, with one hit, or two.
   */
  news: ["All three. Stop the presses.", "All three. You read past the headline.", "All three. The news should call you.", "All three. That’s front-page work."],
  twice: ["All three. Both rounds are yours.", "All three. Same planet, same winner.", "All three. You were listening!", "All three. It came back for nothing.", "All three. New questions, same you.", "All three. And it had practiced.", "All three. That planet needs a hobby.", "All three. It should stop coming back.", "All three. It’s taking this personally."],
  wonBack: ["All three. It doesn’t get away twice.", "All three. Now that’s a comeback.", "All three. It never saw you coming.", "All three. It should’ve kept flying.", "All three. You’d been saving that up."],
  sure: ["Took the sure thing. Boom.", "No need to be greedy. Boom.", "A bomb in the hand. Boom.", "Why risk it? Boom.", "Questions are overrated. Boom.", "You had a bomb. You used it."],
  dud: ["A dud! But the two you got right pay", "The bomb fizzled. The two you got right pay", "Pfft. But the two you got right pay"],
  loose: ["It got away. Its true story didn’t.", "It’s out there. But now you know its story.", "Gone. It left its true story behind.", "It got away. You got the story.", "Off it goes. You’ll meet again."],
  saved: ["Down to your last throw. What a save.", "One chance left, and you took it.", "Two misses, and then THAT.", "It was already packing. What a save."],
  late: ["Cracked it at the last second.", "Made it wait. Cracked it anyway.", "The last one was the one that counted.", "It thought it was getting away."],
  /** In a Rush, of one you'd met that came back told the other way around: right, wrong, and still up as the time ran out. */
  flipRight: ["Oo flipped that one. You noticed.", "Same story, other side up. Nice.", "Oo turned it around. No use.", "Flipped. You still landed it.", "Upside down, and you knew it.", "New words, old story. Sharp."],
  flipWrong: ["You’ve met this one. Oo flipped it!", "Same story, other side up. Gotcha.", "You knew it the right way up.", "Oo flipped it while you blinked."],
  flipLate: ["Oo had flipped that one.", "That one was upside down."],
  /** Under the title, one after another, each time you come by with nothing better to say there (taglines.ts). */
  title: [
    "Big if troo.",
    "You won’t believe stop 5.",
    "A little bird lied to me.",
    "Question everything. Even this.",
    "This message will self-correct.",
    "Trust me, I’m a logo.",
    "Pics, and it still didn’t happen.",
    "It was like that when I got here.",
    "Lies hate this one weird game.",
    "The truth has its shoes on now.",
    "I never lie. Except Fridays.",
    "May contain traces of truth.",
    "Shared by somebody’s uncle.",
    "Do not feed the rumors.",
    "Rumor has it. Rumor’s wrong.",
    "It’s true. My other eye said so.",
    "Look closer. No, closer.",
    "84% of this line is made up.",
    "Experts agree. Which ones? Shh.",
    "Source: a friend of a friend.",
    "Oh no, it’s a fact.",
    "My source is a horse, of course.",
    "Your group chat could use this.",
    "Citation needed.",
    "Don’t look behind the Moon.",
    "Everyone’s cousin saw it happen.",
    "Now with 100% more frogs.",
    "Nobody asked. We checked.",
    "Too good to be true? Let’s see.",
    "Sounds legit.",
    "99 problems, 98 of them made up.",
    "Seen on the internet. So, maybe.",
    "Put your thinking goggles on.",
    "No frogs were harmed. One sulked.",
    "This line may be a lie.",
    "Weird things happen. Check them.",
    "Once more, with evidence.",
    "Lies travel light.",
    "I’ve got my good eye on you.",
    "9 out of 10 lies recommend it.",
    "Truth is out there. Bring snacks.",
    "Nobody panic. It’s only facts.",
    "It’s not a lie if I say it. Wait.",
    "Side effects include being right.",
    "Rated E for Evidence.",
    "This joke has been fact-checked.",
    "I asked the Moon. No comment.",
    "Gullible isn’t in the dictionary.",
    "Somebody’s nose is growing.",
    "Reply all: it’s fake.",
    "Forwarded 14 times. Still wrong.",
    "Pants: not on fire. Yet.",
    "A fact walks into a bar. Ow.",
    "My lawyer says I’m a logo.",
    "Came for the truth. Got a duck.",
    "Made you look.",
    "If it’s online, it’s online.",
    "Your horoscope was a guess.",
    "Big claims. Tiny planets.",
    "The cake was not a lie.",
    "There is no stop 9.",
    "Warning: may cause knowledge.",
  ],
} as const satisfies Record<string, readonly string[]>;

export type LineKind = keyof typeof LINES;

/** What goes before a Big One's name where it's promised: one you've met is back for its second round, and one can be from this week's news. On its `day` (null while that's still to come) it can be that day's own, too (calendar.ts): "Tonight: " is no word for tomorrow. */
export const billing = (b: { id: string; first?: unknown; fresh?: boolean }, day: string | null): string => {
  const its = day && occasionOn(day);
  return (its && its.ids.includes(b.id) && its.bill) || (b.first ? "It’s back: " : b.fresh ? "Big news: " : "The Big One: ");
};

const turns = new Map<LineKind, number>();

/** The next line of its kind: they start somewhere in the list, and then take turns. */
export function nextOf(kind: LineKind, rand: () => number = Math.random): string {
  const list: readonly string[] = LINES[kind];
  const n = turns.get(kind) ?? Math.floor(rand() * list.length);
  turns.set(kind, n + 1);
  return list[n % list.length]!;
}

/** How far each list has come, to be kept with the rest, and taken up from there the next time the app starts: what Oo said yesterday isn't said today. */
export const turnsSoFar = (): Turns => Object.fromEntries(turns);
export function takeTurnsFrom(kept: Turns): void {
  for (const [kind, n] of Object.entries(kept)) turns.set(kind as LineKind, n);
}
export type Turns = Partial<Record<LineKind, number>>;
/** The same, read back from what was kept, whatever that was. */
export const turnsFrom = (d: unknown): Turns => Object.fromEntries(Object.entries(d && typeof d === "object" ? d : {}).filter(([kind, n]) => kind in LINES && Number.isSafeInteger(n) && n >= 0));

/** What Oo has to say on an answer card, if anything: on its own two days, whatever the stop; and where every light was out as you answered (`dark`), depending on whether one's back on (`lit`). */
export function voiceOf({ planet, ok, dark, lit }: { planet: PlanetId | null; ok: boolean; dark: boolean; lit: boolean }): LineKind | null {
  if (planet === "venus") return ok ? "liesRight" : "liesWrong";
  if (planet === "mars") return ok ? "truthsRight" : "truthsWrong";
  return !dark ? null : lit ? "light" : "dark";
}

/** What comes of "You sure?": you stuck to your answer or switched, and it was right or it wasn't. */
export const swayed = (ok: boolean, stuck: boolean) => (stuck ? (ok ? "unmoved" : "stubborn") : ok ? "rescued" : "folded");

/** What comes down on a Troo or Lie: the star, a rematch, what Oo told you (`asked`) and its "You sure?" (`stuck`: whether you stuck to it) have stamps of their own. */
export function stampFor({ ok, troo, golden, rematch, asked, stuck = null }: { ok: boolean; troo: boolean; golden: boolean; rematch: boolean; asked: { bluff: boolean } | null; stuck?: boolean | null }): string {
  if (stuck !== null) return nextOf(swayed(ok, stuck));
  if (!ok) return nextOf(rematch ? "again" : asked?.bluff ? "tricked" : troo ? "doubted" : "fell");
  if (asked) return nextOf(asked.bluff ? "onto" : "helped");
  return nextOf(rematch ? "revenge" : golden ? "golden" : "right");
}

/** What the claim was, said plainly. */
export const truthOf = (troo: boolean) => (troo ? "It’s troo." : "It’s a lie.");
