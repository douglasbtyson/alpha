/**
 * What Troolies hands to the Share sheet: a flight's result, without giving any answer away, or one
 * story to stump a friend with. No React Native imports, so it is unit-tested.
 */
import { planetOf } from "./days";
import { flightNumber } from "./flight";
import type { DayResult } from "./progress";
import { headlineOf, type Claim, type Story } from "./types";

const SPHERE = ["🔵", "🟢", "🟣"];

/** "3 of 3 spheres" as the spheres themselves: lit ones in their colors. */
export function spheresText(lit: number): string {
  return SPHERE.map((s, i) => (i < lit ? s : "⚫")).join("");
}

/** 4230 as "4,230": worked out here, since the iPhone's own way is too slow for a score counting up on every frame. */
export function commas(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ",");
}

/** `fooled`: the pictures of the stories that got you, which give away nothing but where to be careful. */
export function flightText(day: string, r: DayResult, streak: number, fooled: readonly string[] = []): string {
  const lines = [`Troolies flight ${flightNumber(day)}, ${planetOf(day).name} · ${commas(r.score)} points`, r.row ?? r.grid, `Spheres ${spheresText(r.lit)}`];
  if (fooled.length) lines.push(`Fooled by ${fooled.join(" ")}`);
  if (streak > 1) lines.push(`${streak} days in a row`);
  lines.push("Beat that.");
  return lines.join("\n");
}

/** A Rush to beat, and one of its claims to warm up on (with its answer further down, like any story passed on). */
export function rushText(right: number, warmUp: Claim | null): string {
  const dare = `⚡ ${right} right in a 60-second Troolies Rush. Beat me.`;
  return warmUp ? `${dare}\n\nWarm up on this one. ${storyText(warmUp)}` : dare;
}

/** Pushes the answer down, out of the way of the question, where the message is short enough to see at once. */
const FURTHER = "👇\n\n👇\n\n👇";

/**
 * One story to stump a friend with: the question first, and further down the answer, the true story and
 * the page that settles it. The answer always goes along, so a lie is never passed on by itself.
 */
export function storyText(s: Story): string {
  const [ask, told] =
    s.kind === "claim"
      ? [`Troo or lie?\n“${s.say}”`, s.troo ? "It’s TROO." : "It’s a LIE."]
      : s.kind === "warp"
        ? [`What year was this?\n“${s.say}”`, `It was ${s.year}.`]
        : s.kind === "trio"
          ? [`${s.title}: two of these are true and one’s a lie. Which one?\n${s.says.map((x, i) => `${i + 1}. ${x.text}`).join("\n")}`, `The lie is number ${s.says.findIndex((x) => x.lie) + 1}.`]
          : [`${headlineOf(s)}\n${s.intro}`, ""];
  return `${ask}\n\n${FURTHER}\n\n${told ? `${told} ` : ""}${s.punch} ${s.story}\n\n${s.source.name}: ${s.source.url}`;
}
