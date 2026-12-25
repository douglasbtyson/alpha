/**
 * What Troolies hands to the Share sheet: a flight's result or a Rush, each with one of its stories for
 * your friends to try, or one story to stump a friend with. Whatever goes out is a question and never
 * has the answer with it, or nobody is stumped: that goes in a message of its own, once they've guessed
 * (`answerText`). No React Native imports, so it is unit-tested.
 */
import { commas, counted, inWords } from "./ballpark";
import { flightNumber } from "./flight";
import type { Run } from "./game";
import type { Claim, Story } from "./types";

const SPHERE = ["🔵", "🟢", "🟣"];

/** "3 of 3 spheres" as the spheres themselves: lit ones in their colors. */
export function spheresText(lit: number): string {
  return SPHERE.map((s, i) => (i < lit ? s : "⚫")).join("");
}

export { commas };

const NO_PEEKING = "Take a guess. No looking it up!";

/** A story as a question, its answer nowhere in it. */
function question(s: Story): string {
  switch (s.kind) {
    case "claim":
      return `Troo or lie?\n“${s.say}”`;
    case "warp":
      return `What year was this?\n“${s.say}”`;
    case "guess":
      return `${s.say}\nAnywhere from half to double counts.`;
    case "trio":
      return `${s.title}: two of these are true and one’s a lie. Which one?\n${s.says.map((x, i) => `${i + 1}. ${x.text}`).join("\n")}`;
    case "boss":
      return `${s.intro}\n${s.steps[0].ask}\n${s.steps[0].options.map((x, i) => `${i + 1}. ${x}`).join("\n")}`;
  }
}

/** One story to stump a friend with. */
export function askText(s: Story): string {
  return `${s.emoji} ${question(s)}\n\n${NO_PEEKING}`;
}

/** Once they've guessed: the answer, the true story, and the page that settles it. */
export function answerText(s: Story): string {
  return `${s.emoji} ${answerOf(s)} ${s.punch} ${s.story}\n\n${s.source.name}: ${s.source.url}`;
}

function answerOf(s: Story): string {
  switch (s.kind) {
    case "claim":
      return s.troo ? "It’s TROO." : "It’s a LIE.";
    case "warp":
      return `It was ${s.year}.`;
    case "guess":
      return `${[inWords(s.n, s.unit), counted(s)].filter(Boolean).join(" ")}.`;
    case "trio":
      return `The lie is number ${s.says.findIndex((x) => x.lie) + 1}.`;
    case "boss":
      return `It’s number ${s.steps[0].right + 1}.`;
  }
}

/** The story of a flight for friends to try: the first Troo or Lie, Time Warp or Ballpark that got you, or the hardest one that didn't. */
export function dareOf(run: Pick<Run, "stops" | "marks">): { story: Story; got: boolean } | null {
  const short = run.marks.flatMap((m, i) => {
    const story = run.stops[i];
    return story && story.kind !== "trio" && story.kind !== "boss" ? [{ story, got: !m.ok }] : [];
  });
  const hard = (s: Story) => (s.kind === "claim" ? s.level : 1);
  return short.find((x) => x.got) ?? short.sort((a, b) => hard(b.story) - hard(a.story))[0] ?? null;
}

/** How often: "3 times", and "once". */
const often = (n: number) => (n === 1 ? "once" : `${n} times`);

/** A flight's result, for people who may never have heard of the game: how often you were right, what got you, and one to try. `streak`: days in a row. */
export function flightText(run: Pick<Run, "stops" | "marks" | "mode" | "day">, score: number, streak = 0): string {
  const { marks, stops } = run;
  const right = marks.filter((m) => m.ok).length;
  const fooled = marks.flatMap((m, i) => (m.ok ? [] : (stops[i]?.emoji ?? [])));
  const flight = ["Troolies", run.mode === "daily" ? `flight ${flightNumber(run.day)}` : null, `${commas(score)} points`, streak > 1 ? `${streak} days in a row` : null].filter(Boolean).join(" · ");
  const lines = [right === marks.length ? `I told true stories from lies ${right} times out of ${right}. Nothing got past me. 👀` : `I told true stories from lies ${often(right)} out of ${marks.length}.${fooled.length ? ` ${fooled.join(" ")} got me.` : ""}`, flight];
  const dare = dareOf(run);
  if (dare) lines.push("", `${dare.got ? "This one fooled me" : "Now you"}. ${question(dare.story)}`, NO_PEEKING);
  return lines.join("\n");
}

/** A Rush to beat, and one of its claims to warm up on. */
export function rushText(right: number, warmUp: Claim | null): string {
  const dare = `⚡ I told true stories from lies ${often(right)} in 60 seconds. Beat that. (Troolies Rush)`;
  return warmUp ? `${dare}\n\nWarm up on this one. ${question(warmUp)}\n${NO_PEEKING}` : dare;
}
