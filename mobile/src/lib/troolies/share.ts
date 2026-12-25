/**
 * What Troolies hands to the Share sheet: a flight's result or a Rush, each with one of its stories for
 * your friends to try, or one story to stump a friend with. Whatever goes out is a question and never
 * has the answer with it, or nobody is stumped: that goes in a message of its own, once they've guessed
 * (`answerText`). No React Native imports, so it is unit-tested.
 */
import { commas, counted, inWords } from "./ballpark";
import { shortDay } from "./flight";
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
      return `${s.dare.ask}\n${s.steps[s.dare.at].options.map((x, i) => `${i + 1}. ${x}`).join("\n")}`;
  }
}

/** One story to stump a friend with. */
export function askText(s: Story): string {
  return `${s.emoji} ${question(s)}\n\n${NO_PEEKING}`;
}

/** Once they've guessed: the answer, the true story, and the page that settles it. */
export function answerText(s: Story): string {
  return `${s.emoji} ${answerOf(s)} ${s.punch} ${s.story}\n\n${s.source.name}: ${s.source.url}`.replace(/\n\n /, "\n\n");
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
    case "boss": {
      const { right, because } = s.steps[s.dare.at];
      return `It’s number ${right + 1}. ${because}\n\n`;
    }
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

/** A flight's result, taken in at a glance: the day, how many were right, a dot for each in the game's own colors, and one to try. */
export function flightText(run: Pick<Run, "stops" | "marks" | "mode" | "day">): string {
  const { marks } = run;
  const right = marks.filter((m) => m.ok).length;
  // ("Dec 25": the game's own lettering has it in capitals.)
  const day = shortDay(run.day).replace(/[A-Z]+/, (m) => m[0] + m.slice(1).toLowerCase());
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
