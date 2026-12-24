/**
 * What Troolies hands to the Share sheet: a flight's result, without giving any answer away, or one
 * true story to tell a friend. No React Native imports, so it is unit-tested.
 */
import { flightNumber } from "./flight";
import type { DayResult } from "./progress";
import { headlineOf, type Story } from "./types";

const SPHERE = ["🔵", "🟢", "🟣"];

/** "3 of 3 spheres" as the spheres themselves: lit ones in their colors. */
export function spheresText(lit: number): string {
  return SPHERE.map((s, i) => (i < lit ? s : "⚫")).join("");
}

const points = (n: number) => n.toLocaleString("en-US");

export function flightText(day: string, r: DayResult, streak: number): string {
  const lines = [`Troolies flight ${flightNumber(day)} · ${points(r.score)} points`, r.grid, `Spheres ${spheresText(r.lit)}`];
  if (streak > 1) lines.push(`${streak} days in a row`);
  return lines.join("\n");
}

/** One true story, ready to send: what people say, whether it's so, the true story, and the page that settles it. */
export function storyText(s: Story): string {
  const head =
    s.kind === "claim"
      ? `"${s.say}" ${s.troo ? "Sounds made up. It's true." : "Not true."}`
      : s.kind === "warp"
        ? `${s.say} That was in ${s.year}.`
        : headlineOf(s);
  return `${head}\n\n${s.punch} ${s.story}\n\n${s.source.name}: ${s.source.url}`;
}
