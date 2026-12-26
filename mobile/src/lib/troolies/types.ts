/**
 * Troolies' stories (the owner asked for the game in December 2026; docs/troolies.md): the built-in
 * ones are in deck.json, and your troonooz server can add this week's. No React Native imports, so
 * everything in this folder except store.ts is unit-tested.
 */

/** How a story that isn't true fools people. */
export type Trick = "old" | "swapped" | "ai" | "joke" | "half" | "numbers" | "quote" | "madeup" | "stretched" | "scam";

/** What a story is about: its corner of My Sky. */
export type Topic = "ai" | "photos" | "space" | "nature" | "science" | "tech" | "money" | "food" | "history" | "culture";

/** The page that settles a story. */
export interface Source {
  name: string;
  url: string;
}

interface Told {
  id: string;
  /** One emoji that pictures it. */
  emoji: string;
  /** Up to three more that show how it really went, around it in the picture its answer opens on (Scene.tsx). They give it away, so they're never shown before. */
  props?: readonly string[];
  topic: Topic;
  /** How much wider than it is its emoji is drawn, when that's what the story is about. */
  wide?: number;
  /** The bold line once it's revealed: a small surprise. */
  punch: string;
  /** Another one, for when it comes back: a story never ends on a joke you've just heard (`toldAgain`, deck.ts; `punched`, flight.ts). A Pop the Lie's is the joke its lie has as a card in a Rush, and a Big One comes back as a second round with one of its own. One from this week's news has none. */
  back?: string;
  /** The true story, in a sentence or two. */
  story: string;
  source: Source;
  /** The months it belongs to (1-12), for a story about a season; without them, all year. */
  months?: number[];
  /** Found by your troonooz server lately, not one of the built-in ones. */
  fresh?: boolean;
}

/** Troo or Lie: one statement, true or false as worded. */
export interface Claim extends Told {
  kind: "claim";
  say: string;
  troo: boolean;
  /** Only on a lie. */
  trick?: Trick;
  /** A lie that's the game's own invention, not something people say, and the game owns up to it. */
  ours?: boolean;
  /** 1 most people get it, 2 a coin flip, 3 fools most people. */
  level: 1 | 2 | 3;
  /** When it happened, or first went around. */
  year?: number;
  /** How likely it sounds to people who've never looked it up (0 to 100), and how much a mixed table enjoys it (1 to 5), as judged without the answer: what Lie to the Table goes by (table.ts). */
  sounds?: number;
  fun?: number;
  /** The same story told the other way around, with the opposite answer (`flipped`, deck.ts): what's said, a punch line of its own where the story's wouldn't follow, and for a lie people really tell, how it fools them and how likely it sounds. */
  flip?: { say: string; punch?: string; trick?: Trick; sounds?: number };
  /** This is that telling, of this story. */
  flipped?: Claim;
  /** This is one of a Pop the Lie's three statements, by itself (`asSaid`, deck.ts): of which, and which one. */
  said?: { of: Trio; at: number };
  /** The same story as a Fix the Fib (`asFib`, fib.ts): one sentence, its bits in brackets, and in the bent one what's said and what's so: "In 1987, [sea lions|killer whales] near [Seattle]…"; and a punch line of its own where the story's wouldn't follow. `bend`: the same sentence for Your Turn to Lie (`asBend`, bend.ts), all of it true, with a lie for each of three bits, what Oo says to it, and one more lie: "…near [San Diego|Seattle|map: I was there.|Anchorage] took up wearing dead salmon as [pants|hats|And the legs go where?|capes]." */
  fib?: { say: string; punch?: string; bend?: string; same?: readonly (readonly string[])[] };
  /** One that isn't a Fix the Fib may have a sentence like that `bend` too, for Pass the Lie, which goes through seven a game, and for a Twisted: otherwise the day's flights have it as the Troo or Lie it is. */
  bend?: { say: string; punch?: string; same?: readonly (readonly string[])[] };
}

/** What nobody checks when a lie gets by Oo: where, when, how many, how much, who, or some other small thing. */
export type Slip = "map" | "date" | "number" | "price" | "name" | "detail";

/** A piece of a Fix the Fib's sentence, or of a Your Turn to Lie's: plain words, or one of its bits, which can be tapped. */
export interface Part {
  text: string;
  bit?: boolean;
  /** How wide it's laid out (in shares of the letters' size), where that isn't as wide as `text`. */
  em?: number;
  /** What's said in place of `text`: only on the bent bit of a Fix the Fib, and on every bit of a Your Turn to Lie, where any of them can be bent. */
  fib?: string;
  /** Your Turn to Lie: what Oo says when it's told that; and only on the one that gets by, what nobody checks. */
  oo?: string;
  slip?: Slip;
  /** Pass the Lie: where `fib` is one of Oo's jokes, a lie one can tell with a straight face; and other words for `text`, which would be no lie at all. */
  plain?: string;
  same?: readonly string[];
  /** Twisted: on the one that gets by Oo, one more thing it might have been. (On the others that's `plain`.) And what Oo says to `fib` there, where `oo` would give another bit away. */
  other?: string;
  mum?: string;
}

/** Fix the Fib: a true sentence with one bit of it bent. It's a Troo or Lie's story told another way, and one star with it. */
export interface Fib extends Told {
  kind: "fib";
  /** The whole sentence as it really goes, and the same in its pieces. */
  say: string;
  parts: readonly Part[];
  level: 1 | 2 | 3;
  /** The Troo or Lie whose story it is. */
  of: Claim;
}

/** Your Turn to Lie: a true sentence with three bits that can each be bent, and one lie to slip past Oo. Another telling of a Troo or Lie's story, like Fix the Fib. */
export interface Bend extends Told {
  kind: "bend";
  /** The whole sentence, which is true, and the same in its pieces. */
  say: string;
  parts: readonly Part[];
  level: 1 | 2 | 3;
  of: Claim;
}

/** One bit of a made-up post that can be tapped, and what Oo says when it is. */
export interface Bit {
  /** What it says; in the picture, the emoji it's drawn with, or the words on a sign or in a corner. */
  text: string;
  oo: string;
  /** It gives the post away. */
  fishy?: true;
}

/** Where a post's picture was taken (PostPicture.tsx). */
export type Place = "day" | "night" | "space" | "sea" | "beach" | "snow" | "street" | "dusk" | "storm" | "desert" | "indoors" | "arcade" | "studio" | "paper";

/** Something in a post's picture. */
export interface Drawn extends Bit {
  /** What it is, for VoiceOver: everything there is to see in it, fishy or not. (The one word of a sign is spelled out, right or wrong.) */
  is: string;
  /** What VoiceOver calls it while it's still to be found, when what it `is` says what's wrong with it. */
  aloud?: string;
  /** How it's drawn, when it isn't simply its emoji: words on a sign, on a boarding pass or a blackboard, melting off a wall, or in small print in a corner; two of its emoji melting into each other; and what no emoji shows, its `text` then being just a name for it. */
  as?: "sign" | "ticket" | "board" | "melt" | "print" | "ghost" | "hand" | "melon" | "ring" | "trampoline" | "shadow";
  /** Where its middle is, in shares of the picture's width and height; how tall it is, in shares of its height; how far it's turned, in degrees; and how much wider than tall it is than its emoji. */
  x: number;
  y: number;
  size: number;
  turn?: number;
  wide?: number;
  /** It faces the other way. */
  flip?: true;
  /** It's what the rumor is about: a tap on it costs nothing, since it's what's being claimed, not what gives it away. */
  free?: true;
}

/** A post the game made up, spreading a rumor people really pass along. */
export interface Post {
  /** Whose it is: the account's name, its handle or whatever stands under the name (`at`), and its picture (`face`). */
  who: Bit & { at: string; face: string };
  when: Bit;
  /** What's said before the rumor, and after it. `small`: in tiny print. */
  open: Bit;
  rumor: string;
  push: Bit & { small?: true };
  place: Place;
  drawn: readonly Drawn[];
  /** Under the picture, one of the two: where it links to, or what somebody (`by`) answered. */
  link?: Bit;
  reply?: Bit & { by: string };
  likes: string;
}

/** Smells Fishy: a made-up post about something that isn't so, with three bits that give it away. A Troo or Lie's story told another way, like Fix the Fib. */
export interface Fishy extends Told {
  kind: "fishy";
  /** What people say, as the Troo or Lie has it. */
  say: string;
  trick?: Trick;
  level: 1 | 2 | 3;
  post: Post;
  of: Claim;
  /** The stop it takes the place of, for someone who hasn't been flying long enough to meet this kind (`known`, flight.ts). */
  instead?: Story;
}

/** One of a Pop the Lie's three. `note`: on a true one, the story behind it in a few words, when the trio's own doesn't tell it. The rest is for when it's a card of its own (`asSaid`, deck.ts): how it's said there, where it takes other words without its title, a joke and a picture. (One from the week's news has none of that.) */
export interface Statement {
  text: string;
  lie?: boolean;
  note?: string;
  alone?: string;
  quip?: string;
  icon?: string;
}

/** Pop the Lie: one story, two true statements and one lie. */
export interface Trio extends Told {
  kind: "trio";
  title: string;
  /** What that is, in a line, for someone who has never heard of it; it gives none of the three away. */
  setup?: string;
  /** Three statements, one of them a lie. */
  says: Statement[];
  trick: Trick;
  /** Its lie is the game's own invention, not something people say, and the game owns up to it. */
  ours?: boolean;
  level: 1 | 2 | 3;
  /** On a hunt's line-up (hunt.ts), what pictures the question: the lie's own emoji would give it away. */
  sign?: string;
}

/** Time Warp: when did this really happen? */
export interface Warp extends Told {
  kind: "warp";
  say: string;
  year: number;
  /** The years on the dial. */
  from: number;
  to: number;
  /** The story its year comes from, where another one tells it: never on the same flight, nor just before or after it. */
  of?: string;
}

/** Ballpark: how many, or how much, really? */
export interface Guess extends Told {
  kind: "guess";
  say: string;
  /** The real number. */
  n: number;
  /** What it counts ("KitKat bars"), or "$" for money. */
  unit: string;
  /** The ends of the dial, both powers of ten. */
  from: number;
  to: number;
  /** What the swarm is made of, when it isn't the story's own emoji: banknotes, for a price. */
  pile?: string;
  /** The story its number comes from: never on the same flight, nor just before or after it. */
  of?: string;
}

/** One of the two things in a Chicken or Egg. */
export interface Thing {
  emoji: string;
  /** As it goes in a sentence: "the first smartphone", "Coca-Cola". */
  name: string;
  year: number;
  /** The story that tells its year, and the page that settles it. */
  of: string;
  source: Source;
}

/** Chicken or Egg: which of two things came first? */
export interface Eggs extends Told {
  kind: "eggs";
  /** What it asks, in a line: "Which came first: Coca-Cola or cat photos with funny captions?" */
  say: string;
  /** The older one, and the one that came along after it. */
  first: Thing;
  then: Thing;
  /** The stop it takes the place of, for someone who hasn't been flying long enough to meet this kind (`known`, flight.ts). */
  instead?: Story;
}

/** One question of The Big One. */
export interface BossStep {
  ask: string;
  /** Its answers: three, the first straight ahead and the other two left and right of it, or two, left and right. */
  options: [string, string] | [string, string, string];
  /** Which of them is right. */
  right: 0 | 1 | 2;
  because: string;
}

/** The Big One: a famous misunderstood story told in three questions. */
export interface Boss extends Told {
  kind: "boss";
  title: string;
  intro: string;
  steps: [BossStep, BossStep, BossStep];
  /** Its best question, told so that it can go to a friend on its own: which one, and how it's asked. */
  dare: { at: 0 | 1 | 2; ask: string };
  /** What's said when all three were right. (One from the week's news takes a line from lines.ts.) */
  won?: string;
  /** What its end card tells in place of `story`, which would only tell its three answers over again: something they didn't say. (My Sky and whoever it's shared with get the whole `story`.) */
  adds?: string;
  /** Its second round, for whoever meets it again: three more questions about the same story, told anew. One from the week's news has none: it's flown once. */
  again?: Pick<Boss, "intro" | "steps" | "punch" | "story" | "adds">;
  /** The day it was found, for one from the week's news: it flies from the next day on, so the day before can tell you of it. */
  found?: string;
  /** In its second round (`secondRound`), as it was the first time. */
  first?: Boss;
  /** The same story as Oo tells it by the fire (`asTale`, tale.ts), for whoever knows it. */
  tale?: Yarn;
}

/** One line of a Tall Tale, as it's written: what Oo says, with the lie and what's so in brackets on the ones that can be bent ("…makes a copy out of [wax|plaster]."); what it says when you doubt it and it's so; and what it owns up to when it wasn't. */
export interface YarnLine {
  say: string;
  so: string;
  caught?: string;
}

/** A Tall Tale as it's written: how it opens, which is always so, its lines, and a punch line and a true story of its own. */
export interface Yarn {
  opens: string;
  lines: readonly YarnLine[];
  punch: string;
  story: string;
}

/** Tall Tale: a Big One you've met, told by Oo, with one or two of its lines bent, or none. Another telling of the Big One's story, like its second round. */
export interface Tale extends Told {
  kind: "tale";
  title: string;
  opens: string;
  /** Each in its pieces, with the fib in it where it's bent, and what Oo says once you've called it a lie. */
  lines: readonly { parts: readonly Part[]; says: string }[];
  /** Which of them are bent, and the same as a number (`Twist`, tale.ts). */
  bent: readonly number[];
  twist: number;
  of: Boss;
  /** The stop it takes the place of, for someone who hasn't been flying long enough to meet this kind (`known`, flight.ts). */
  instead?: Story;
}

/** One of the three wheels of a Twisted: which piece of the sentence it is, the lie it came with, what Oo says to that, the two things that are left on it, in the order they come up, and which of those is so. And only on the dull one, what nobody checks. */
export interface Wheel {
  bit: number;
  wrong: string;
  oo: string;
  on: readonly [string, string];
  so: 0 | 1;
  slip?: Slip;
}

/** Twisted: a Troo or Lie's story, mostly one you haven't heard, in one sentence with all three of its bits wrong, to be turned right. Another telling of it, like a Your Turn to Lie. */
export interface Twisted extends Told {
  kind: "twisted";
  /** The whole sentence as it really goes, and the same in its pieces. */
  say: string;
  parts: readonly Part[];
  wheels: readonly Wheel[];
  /** On which of the wheels what's so comes up first, as a number (`TWISTS`, twisted.ts). */
  twist: number;
  level: 1 | 2 | 3;
  of: Claim;
  /** The stop it takes the place of, for someone who hasn't been flying long enough to meet this kind (`known`, flight.ts). */
  instead?: Story;
}

export type Story = Claim | Fib | Bend | Fishy | Trio | Warp | Guess | Eggs | Boss | Tale | Twisted;
export type StopKind = Story["kind"];

export interface Deck {
  claims: Claim[];
  trios: Trio[];
  warps: Warp[];
  guesses: Guess[];
  eggs: Eggs[];
  bosses: Boss[];
}

/** What a story says in one line, for lists, the sky and sharing. */
export function headlineOf(s: Story): string {
  return s.kind === "trio" || s.kind === "boss" || s.kind === "tale" ? s.title : s.say;
}

/** A title with a period of its own, for VoiceOver to stop at when more is read after it. */
export const asSentence = (title: string) => (/[.!?…][”"’')]*$/.test(title) ? title : `${title}.`);
