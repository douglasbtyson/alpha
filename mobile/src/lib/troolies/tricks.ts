/**
 * How untrue stories fool people, as Troolies tells it, and the topics its stories are about. No
 * React Native imports, so it is unit-tested.
 */
import type { Topic, Trick } from "./types";

/** Each trick's name (on the badge once a story is revealed), what one of its lies is called, what a lot of them are, and how it works, in one short line with a wink. */
export const TRICKS: Record<Trick, { name: string; one: string; many: string; tip: string }> = {
  old: { name: "Old news", one: "piece of old news", many: "old news", tip: "It happened, all right. Just not now. Check the date." },
  swapped: { name: "Swapped photo", one: "swapped photo", many: "swapped photos", tip: "Real picture, wrong story. Where did it run first?" },
  ai: { name: "Made with AI", one: "AI fake", many: "AI fakes", tip: "Nobody else filmed it? Wait for a second angle." },
  joke: { name: "It was a joke", one: "runaway joke", many: "runaway jokes", tip: "It was a joke. Then somebody took it seriously." },
  half: { name: "Missing half", one: "half-truth", many: "half-truths", tip: "Starts out true, then skips the good part." },
  numbers: { name: "Bent numbers", one: "bent number", many: "bent numbers", tip: "97% of numbers sound true. We made that one up." },
  quote: { name: "Fake quote", one: "fake quote", many: "fake quotes", tip: "Great line. Wrong mouth." },
  madeup: { name: "Made up", one: "made-up story", many: "made-up stories", tip: "Everybody heard about it. Nobody saw it." },
  stretched: { name: "Stretched truth", one: "stretched story", many: "stretched stories", tip: "A grain of truth that grew with every telling." },
  scam: { name: "Scam bait", one: "scam", many: "scam bait", tip: "It rushes you toward a link. Go to the real site yourself." },
};

export const TRICK_IDS = Object.keys(TRICKS) as Trick[];

/** A trick's name inside a sentence: "made with AI". */
export const trickInLine = (t: Trick) => TRICKS[t].name.toLowerCase().replace(/\bai\b/g, "AI");

/** The topics: what each is called, and, shorter, what its corner of My Sky says. */
export const TOPICS: Record<Topic, { name: string; sky: string }> = {
  ai: { name: "AI", sky: "AI" },
  photos: { name: "Pictures", sky: "Pictures" },
  space: { name: "Space", sky: "Space" },
  nature: { name: "Animals & Earth", sky: "Nature" },
  science: { name: "Science", sky: "Science" },
  tech: { name: "Tech", sky: "Tech" },
  money: { name: "Money & brands", sky: "Money" },
  food: { name: "Food", sky: "Food" },
  history: { name: "History", sky: "History" },
  culture: { name: "Movies, music & sports", sky: "Pop culture" },
};

export const TOPIC_IDS = Object.keys(TOPICS) as Topic[];
