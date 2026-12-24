/**
 * Every day of the week is its own planet, the one it's named after, and one thing pays more on it
 * (docs/troolies.md). No React Native imports, so it is unit-tested.
 */
import type { StopKind, Story } from "./types";

export type PlanetId = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";

export interface DayPlanet {
  id: PlanetId;
  /** What the day is called here. */
  name: string;
  /** What's different about its flight, in one line. */
  rule: string;
  /** How the day got its name: the line under the title that day. */
  why: string;
}

/** Sunday first, the way a Date counts them. */
export const DAY_PLANETS: readonly [DayPlanet, DayPlanet, DayPlanet, DayPlanet, DayPlanet, DayPlanet, DayPlanet] = [
  { id: "sun", name: "SUN DAY", rule: "Two in a row relight a sphere.", why: "Sunday really is the Sun’s day." },
  { id: "moon", name: "MOON DAY", rule: "Low gravity: streaks climb twice as fast.", why: "Monday really is the Moon’s day." },
  { id: "mars", name: "TROOSDAY", rule: "Every TROO you call right pays double.", why: "Mars’s day. Just ask a mardi." },
  { id: "mercury", name: "WHENSDAY", rule: "Time Warp pays triple.", why: "Mercury’s day. Ask a mercredi." },
  { id: "jupiter", name: "THOR’S DAY", rule: "The Big One pays double.", why: "Thursday really is Thor’s day." },
  { id: "venus", name: "LIE-DAY", rule: "Every lie you catch pays double.", why: "Venus’s day. Ask a vendredi." },
  { id: "saturn", name: "SATURN DAY", rule: "Your gold star pays double.", why: "Saturday really is Saturn’s day." },
];

/** Which day of the week it is, Sunday 0. */
export const weekday = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();

export const planetOf = (day: string): DayPlanet => DAY_PLANETS[weekday(day)]!;
export const planetBy = (id: PlanetId): DayPlanet => DAY_PLANETS.find((p) => p.id === id)!;

/** What's said as a stop begins: the day's rule on the first, and that this is the one it's about at the Time Warp or The Big One. */
export function ruleAt(planet: PlanetId | null, at: number, kind: StopKind): string | null {
  if (!planet) return null;
  const { name, rule } = planetBy(planet);
  if (at === 0) return `${name}! ${rule}`;
  if (planet === "mercury" && kind === "warp") return `${name}! This one pays triple.`;
  return planet === "jupiter" && kind === "boss" ? `${name}! This one pays double.` : null;
}

/** How many times over the day's planet pays for a right answer to `story`: 1 when it's not its kind of thing. */
export function paysOn(planet: PlanetId | null, story: Story | undefined): number {
  if (!story) return 1;
  if (planet === "mars") return story.kind === "claim" && story.troo ? 2 : 1;
  if (planet === "venus") return (story.kind === "claim" && !story.troo) || story.kind === "trio" ? 2 : 1;
  if (planet === "mercury") return story.kind === "warp" ? 3 : 1;
  if (planet === "jupiter") return story.kind === "boss" ? 2 : 1;
  return 1;
}

/** The planets landed on so far, by the days flown: seven is all of them. */
export const planetsSeen = (days: Record<string, unknown>): Set<PlanetId> => new Set(Object.keys(days).map((day) => planetOf(day).id));
