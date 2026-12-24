/**
 * How untrue stories fool people, as Troolies tells it, and the topics its stories are about. No
 * React Native imports, so it is unit-tested.
 */
import type { Topic, Trick } from "./types";

/** Each trick's name (on the badge once a story is revealed), and how to catch it next time, in one short line. */
export const TRICKS: Record<Trick, { name: string; tip: string }> = {
  old: { name: "Old news", tip: "It happened, just not now. Check the date." },
  swapped: { name: "Swapped photo", tip: "A real picture with the wrong story. Look for where it first ran." },
  ai: { name: "Made with AI", tip: "Too perfect, too odd, or no one else filmed it? Wait for a second angle." },
  joke: { name: "It was a joke", tip: "Somebody was kidding, then the joke lost its label. Find where it began." },
  half: { name: "Missing half", tip: "What it says is true. What it leaves out changes everything." },
  numbers: { name: "Bent numbers", tip: "A real number doing the wrong job. Ask: compared to what?" },
  quote: { name: "Fake quote", tip: "Great line, wrong mouth. Look for where and when it was said." },
  madeup: { name: "Made up", tip: "No source, just a good story. Ask who saw it first." },
  stretched: { name: "Stretched", tip: "A grain of truth that grew every time it was told." },
  scam: { name: "Scam bait", tip: "It rushes you toward a link. Go to the real site yourself." },
};

export const TRICK_IDS = Object.keys(TRICKS) as Trick[];

/** A trick's name inside a sentence: "made with AI". */
export const trickInLine = (t: Trick) => TRICKS[t].name.toLowerCase().replace(/\bai\b/g, "AI");

/** The topics: what each is called, and its corner of My Sky. */
export const TOPICS: Record<Topic, { name: string; sky: string }> = {
  ai: { name: "AI", sky: "The Machine" },
  photos: { name: "Pictures", sky: "The Lens" },
  space: { name: "Space", sky: "The Deep" },
  nature: { name: "Animals & Earth", sky: "The Wild" },
  science: { name: "Science", sky: "The Lab" },
  tech: { name: "Tech", sky: "The Wire" },
  money: { name: "Money & brands", sky: "The Till" },
  food: { name: "Food", sky: "The Kitchen" },
  history: { name: "History", sky: "The Archive" },
  culture: { name: "Movies, music & sports", sky: "The Stage" },
};

export const TOPIC_IDS = Object.keys(TOPICS) as Topic[];
