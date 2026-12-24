/**
 * Every day of the week is its own planet, the one it's named after, with its own route and one thing
 * that's different there (docs/troolies.md). A free flight goes back to one you've flown on its day,
 * or out into open space. No React Native imports, so it is unit-tested.
 */
import type { StopKind, Story } from "./types";

export type PlanetId = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";

export interface DayPlanet {
  id: PlanetId;
  /** What the day is called here. */
  name: string;
  /** The planet itself, as in "OFF TO THE MOON!" */
  place: string;
  /** What's different about its flight, in one line. */
  rule: string;
  /** How the day got its name: the line under the title that day. */
  why: string;
}

/** Sunday first, the way a Date counts them. */
export const DAY_PLANETS: readonly [DayPlanet, DayPlanet, DayPlanet, DayPlanet, DayPlanet, DayPlanet, DayPlanet] = [
  { id: "sun", name: "SUN DAY", place: "THE SUN", rule: "Oo’s sunstruck. Careful with its tips.", why: "Sunday really is the Sun’s day." },
  { id: "moon", name: "MOON DAY", place: "THE MOON", rule: "The dark side. Streaks count double.", why: "Monday really is the Moon’s day." },
  { id: "mars", name: "TROOSDAY", place: "MARS", rule: "Every TROO you call right pays double.", why: "Mars’s day. Just ask a mardi." },
  { id: "mercury", name: "WHENSDAY", place: "MERCURY", rule: "Two Time Warps, and both pay double.", why: "Mercury’s day. Ask a mercredi." },
  { id: "jupiter", name: "THOR’S DAY", place: "JUPITER", rule: "Lightning strikes twice: two Big Ones.", why: "Thursday really is Thor’s day." },
  { id: "venus", name: "LIE-DAY", place: "VENUS", rule: "Every lie you catch pays double.", why: "Venus’s day. Ask a vendredi." },
  { id: "saturn", name: "SATURN DAY", place: "SATURN", rule: "Your gold star pays double.", why: "Saturday really is Saturn’s day." },
];

/** The stops of a flight in open space, in order: something quick first, the big story last. */
export const ROUTE: readonly StopKind[] = ["claim", "claim", "trio", "claim", "warp", "claim", "trio", "boss"];

/** The stops of each planet's flight, in order. No two days fly alike, and The Big One is always last. */
export const ROUTES: Readonly<Record<PlanetId, readonly StopKind[]>> = {
  sun: ["claim", "trio", "claim", "warp", "claim", "trio", "claim", "boss"],
  moon: ["claim", "claim", "warp", "trio", "claim", "claim", "trio", "boss"],
  mars: ["trio", "claim", "claim", "warp", "claim", "trio", "claim", "boss"],
  mercury: ["claim", "warp", "claim", "trio", "claim", "warp", "claim", "boss"],
  jupiter: ["claim", "trio", "claim", "boss", "warp", "claim", "boss"],
  venus: ["trio", "claim", "claim", "trio", "warp", "claim", "trio", "boss"],
  saturn: ["claim", "claim", "trio", "claim", "warp", "trio", "claim", "boss"],
};

export const routeOf = (planet: PlanetId | null): readonly StopKind[] => (planet ? ROUTES[planet] : ROUTE);

/** How many of a kind of stop a route has. */
export const stopsOf = (planet: PlanetId | null, kind: StopKind): number => routeOf(planet).filter((k) => k === kind).length;

/** Which day of the week it is, Sunday 0. */
export const weekday = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();

export const planetOf = (day: string): DayPlanet => DAY_PLANETS[weekday(day)]!;
export const planetBy = (id: PlanetId): DayPlanet => DAY_PLANETS.find((p) => p.id === id)!;

/** What's said as a stop begins: the planet's rule on the first (`free`: it isn't its day), and that this is what it's about at a Time Warp or the second Big One. */
export function ruleAt(planet: PlanetId | null, at: number, kind: StopKind, free = false): string | null {
  if (!planet) return null;
  const { name, place, rule } = planetBy(planet);
  if (at === 0) return free ? `OFF TO ${place}! ${rule}` : `${name}! ${rule}`;
  if (planet === "mercury" && kind === "warp") return "This one pays double.";
  return planet === "jupiter" && kind === "boss" && at === ROUTES.jupiter.length - 1 ? "And the second strike." : null;
}

/** How many times over the planet pays for a right answer to `story`: 1 when it's not its kind of thing. */
export function paysOn(planet: PlanetId | null, story: Story | undefined): number {
  if (!story) return 1;
  if (planet === "mars") return story.kind === "claim" && story.troo ? 2 : 1;
  if (planet === "venus") return (story.kind === "claim" && !story.troo) || story.kind === "trio" ? 2 : 1;
  if (planet === "mercury") return story.kind === "warp" ? 2 : 1;
  return 1;
}

/** The planets you've flown on their day. */
export const planetsSeen = (days: Record<string, unknown>): Set<PlanetId> => new Set(Object.keys(days).map((day) => planetOf(day).id));
