/**
 * How untrue stories fool people, as Troolies tells it, and the topics its stories are about. No
 * React Native imports, so it is unit-tested.
 */
import type { Topic, Trick } from "./types";

/** Each trick's name (on the badge once a story is revealed), what one of its lies is called, what a lot of them are, what pictures it on a hunt, and how it works, in one short line with a wink. */
export const TRICKS: Record<Trick, { name: string; one: string; many: string; sign: string; tip: string }> = {
  old: { name: "Old news", one: "piece of old news", many: "old news", sign: "📰", tip: "It happened, all right. Just not now. Check the date." },
  swapped: { name: "Swapped photo", one: "swapped photo", many: "swapped photos", sign: "🖼️", tip: "Real picture, wrong story. Where did it run first?" },
  ai: { name: "Made with AI", one: "AI fake", many: "AI fakes", sign: "🤖", tip: "Nobody else filmed it? Wait for a second angle." },
  joke: { name: "It was a joke", one: "runaway joke", many: "runaway jokes", sign: "🤡", tip: "Then it got passed along without the punch line." },
  half: { name: "Missing half", one: "half-truth", many: "half-truths", sign: "🌗", tip: "It starts out true, then leaves out the part that matters." },
  numbers: { name: "Bent numbers", one: "bent number", many: "bent numbers", sign: "🧮", tip: "97% of numbers sound true. We made that one up." },
  quote: { name: "Fake quote", one: "fake quote", many: "fake quotes", sign: "💬", tip: "Great line. Wrong mouth." },
  madeup: { name: "Made up", one: "made-up story", many: "made-up stories", sign: "🎭", tip: "It was too good to check, so nobody did." },
  stretched: { name: "Stretched truth", one: "stretched story", many: "stretched stories", sign: "🪗", tip: "A grain of truth that grew with every telling." },
  scam: { name: "Scam bait", one: "scam", many: "scam bait", sign: "🎣", tip: "It rushes you toward a link. Go to the real site yourself." },
};

/** How a lie works that's the game's own, and that nobody ever passed along. */
const OURS: Partial<Record<Trick, string>> = {
  stretched: "There was a grain of truth. Oo did the stretching.",
  half: "It starts out true. Then Oo took over.",
  numbers: "Oo does its own math.",
};

/** How a lie worked, in one short line: a real one, or one the game made up (`ours`). */
export const tipOf = (t: Trick, ours = false): string => (ours ? (OURS[t] ?? "This one’s all Oo. Don’t pass it on.") : TRICKS[t].tip);

export const TRICK_IDS = Object.keys(TRICKS) as Trick[];

/** A trick's name inside a sentence: "made with AI". */
export const trickInLine = (t: Trick) => TRICKS[t].name.toLowerCase().replace(/\bai\b/g, "AI");

/** The topics: what each is called, and, shorter, what its corner of My Sky says, and what pictures it. */
export const TOPICS: Record<Topic, { name: string; sky: string; emoji: string }> = {
  ai: { name: "AI", sky: "AI", emoji: "🤖" },
  photos: { name: "Pictures", sky: "Pictures", emoji: "📸" },
  space: { name: "Space", sky: "Space", emoji: "🚀" },
  nature: { name: "Animals & Earth", sky: "Nature", emoji: "🐾" },
  science: { name: "Science", sky: "Science", emoji: "🧪" },
  tech: { name: "Tech", sky: "Tech", emoji: "📱" },
  money: { name: "Money & brands", sky: "Money", emoji: "💰" },
  food: { name: "Food", sky: "Food", emoji: "🍕" },
  history: { name: "History", sky: "History", emoji: "🏛️" },
  culture: { name: "Movies, music & sports", sky: "Pop culture", emoji: "🎬" },
};

export const TOPIC_IDS = Object.keys(TOPICS) as Topic[];
