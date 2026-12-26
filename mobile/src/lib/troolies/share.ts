/**
 * What Troolies hands to the Share sheet: a flight's result or a Rush, each with one of its stories for
 * your friends to try, or one story to stump a friend with. Whatever goes out is a question and never
 * has the answer with it, or nobody is stumped: that goes in a message of its own, once they've guessed
 * (`answerText`). No React Native imports, so it is unit-tested.
 */
import { commas, counted, inWords } from "./ballpark";
import { bentAt } from "./bend";
import { capital, sidesOf } from "./eggs";
import { asFib, bent, fibIn } from "./fib";
import { dayInText } from "./flight";
import type { Run } from "./game";
import { quoted } from "./quotes";
import type { Bend, Claim, Fib, Fishy, Story, Tale, Twisted } from "./types";

export { commas };

const NO_PEEKING = "Take a guess. No looking it up!";

/** In quotes at the end of a sentence. */
const ending = (text: string) => quoted(/[.”]$/.test(text) ? text : `${text}.`);
/** A sentence, with a period where it hasn't an ending. (What a round is about, from the weekly look-up, may come without one.) */
const stopped = (text: string) => (/[.!?”]$/.test(text) ? text : `${text}.`);

/** A Your Turn to Lie for a friend to try, once Oo has bought it: the sentence with your own lie in it (`bit`: which of its pieces). */
export const asYours = (s: Bend, bit: number): Yours => ({ ...s, kind: "fib", parts: bentAt(s.parts, bit), yours: true });
type Yours = Fib & { yours: true };
const isYours = (s: Story): boolean => "yours" in s;

/** A story as a question, its answer nowhere in it. */
function question(story: Story): string {
  const s = asFirst(story);
  switch (s.kind) {
    case "claim":
      return `Troo or lie?\n${quoted(s.say)}`;
    case "fib":
      return `${isYours(s) ? "I changed one bit of a true story. Which one?" : "One bit of this is a lie. Which one?"}\n${quoted(bent(s.parts))}`;
    case "eggs":
      return `Which came first?\n${sidesOf(s).map((x, i) => `${i + 1}. ${capital(x.name)}`).join("\n")}`;
    case "warp":
      return `What year was this?\n${quoted(s.say)}`;
    case "guess":
      return `${s.say}\nAnywhere from half to double counts.`;
    case "trio": {
      // ("Bear or costume?", and a hunt's "Find the scam.", end a sentence already.)
      const about = s.setup ? `${stopped(s.title)} ${stopped(s.setup)} Two` : /[.!?]$/.test(s.title) ? `${s.title} Two` : `${s.title}: two`;
      return `${about} of these are true and one’s a lie. Which one?\n${s.says.map((x, i) => `${i + 1}. ${x.text}`).join("\n")}`;
    }
    case "boss":
      return `${s.dare.ask}\n${s.steps[s.dare.at].options.map((x, i) => `${i + 1}. ${x}`).join("\n")}`;
  }
}

/** A Big One goes to a friend with its best question, which its first round has, whichever you had. And a Your Turn to Lie tells what's so: it goes as the Fix the Fib it also is, or as a Troo or Lie. So does a Twisted, whose wheels are only on the screen, and a Smells Fishy, whose post is; and a Tall Tale goes as the Big One it's told of. */
type Asked = Exclude<Story, Bend | Fishy | Tale | Twisted>;
const asFirst = (s: Story): Asked => (s.kind === "boss" && s.first ? s.first : s.kind === "bend" || s.kind === "twisted" ? (asFib(s.of) ?? s.of) : s.kind === "fishy" || s.kind === "tale" ? s.of : s);

/** One story to stump a friend with. */
export function askText(story: Story): string {
  const s = asFirst(story);
  // (A Fix the Fib's own emoji is of what's so: a dancer, where it says they were laughing. A hunt's is of the lie, and a Chicken or Egg's of the one that came first.)
  const sign = s.kind === "fib" ? (isYours(s) ? "🤥" : "🔧") : s.kind === "eggs" ? "🥚" : s.kind === "trio" ? s.sign : undefined;
  return `${sign ?? s.emoji} ${question(s)}\n\n${NO_PEEKING}`;
}

/** Once they've guessed: the answer, the true story, and the page that settles it. */
export function answerText(story: Story): string {
  const s = asFirst(story);
  return `${s.emoji} ${answerOf(s)} ${s.punch} ${s.story}\n\n${s.source.name}: ${s.source.url}`.replace(/\n\n /, "\n\n");
}

function answerOf(s: Asked): string {
  switch (s.kind) {
    case "claim":
      return s.troo ? "It’s TROO." : "It’s a LIE.";
    case "fib": {
      const { said, so } = fibIn(s.parts);
      return `The lie was ${ending(said)} It’s really ${ending(so)}`;
    }
    case "eggs":
      return `It’s number ${sidesOf(s).indexOf(s.first) + 1}.`;
    case "warp":
      return `It was ${s.year}.`;
    case "guess":
      return `${[inWords(s.n, s.unit), counted(s)].filter(Boolean).join(" ")}.`;
    case "trio":
      return `The lie is number ${s.says.findIndex((x) => x.lie) + 1}.`;
    case "boss": {
      const { right, because } = s.steps[s.dare.at];
      return `It’s number ${right + 1}. ${because}\n\n`;
    }
  }
}

/** The story of a flight for friends to try: the first one that got you, or the hardest one that didn't (not a Pop the Lie, a Big One, or a tale of one: too much to read for somebody who hasn't heard of the game). */
export function dareOf(run: Pick<Run, "stops" | "marks">): { story: Story; got: boolean } | null {
  const short = run.marks.flatMap((m, i) => {
    const story = run.stops[i];
    // (Oo not buying your lie, a post getting away from you, or a lock that wouldn't open, doesn't mean its story fooled you.)
    return story && story.kind !== "trio" && story.kind !== "boss" && story.kind !== "tale" ? [{ story, got: !m.ok && !["bend", "fishy", "twisted"].includes(story.kind) }] : [];
  });
  const hard = (s: Story) => ("level" in s ? s.level : 1);
  return short.find((x) => x.got) ?? short.sort((a, b) => hard(b.story) - hard(a.story))[0] ?? null;
}

/** A flight's result, taken in at a glance: the day, how many were right, a dot for each in the game's own colors, and one to try. */
export function flightText(run: Pick<Run, "stops" | "marks" | "mode" | "day">): string {
  const { marks } = run;
  const right = marks.filter((m) => m.ok).length;
  // ("Dec 25": the game's own lettering has it in capitals.)
  const day = dayInText(run.day);
  const lines = [`Troolies${run.mode === "daily" ? `, ${day}` : ""}: ${right} of ${marks.length}${right === marks.length ? " 👀" : ""}`, marks.map((m) => (m.ok ? "🟡" : "🟣")).join("")];
  const dare = dareOf(run);
  if (dare) lines.push("", `${dare.got ? "This one fooled me" : "Now you"}. ${question(dare.story)}`, NO_PEEKING);
  return lines.join("\n");
}

/** A Rush to beat, and one of its claims to warm up on. */
export function rushText(right: number, warmUp: Claim | null): string {
  const dare = `⚡ Troolies Rush: ${right} right in 60 seconds. Beat that.`;
  return warmUp ? `${dare}\n\nWarm up on this one. ${question(warmUp)}\n${NO_PEEKING}` : dare;
}
