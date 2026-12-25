/**
 * Every day of the week is its own planet, the one it's named after, with its own route and one thing
 * that's different there (docs/troolies.md). A free flight goes back to one you've flown on its day,
 * or out into open space. No React Native imports, so it is unit-tested.
 */
import type { StopKind } from "./types";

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
  { id: "sun", name: "SUN DAY", place: "THE SUN", rule: "Ask Oo every time. Watch its eyes.", why: "The Sun’s own day. It earned it." },
  { id: "moon", name: "MOON DAY", place: "THE MOON", rule: "It’s dark. Get one right, get a light.", why: "The Moon’s day. Explains a lot." },
  { id: "mars", name: "TROOSDAY", place: "MARS", rule: "Oo can’t lie today. Ask it once.", why: "Mars’s day, at least in Spain." },
  { id: "mercury", name: "WHENSDAY", place: "MERCURY", rule: "Two Time Warps. Bring a watch.", why: "Mercury’s day. Just ask France." },
  { id: "jupiter", name: "THOR’S DAY", place: "JUPITER", rule: "Lightning strikes twice: two Big Ones.", why: "Thor’s day. Bring a hammer." },
  { id: "venus", name: "LIE-DAY", place: "VENUS", rule: "Oo only lies today. Ask it anyway.", why: "Venus’s day. All’s fair in love." },
  { id: "saturn", name: "SATURN DAY", place: "SATURN", rule: "Two gold stars today. Spend them well.", why: "Saturn’s day. Hence the rings." },
];

/** The stops of a flight in open space, in order: something quick first, the big story last. */
export const ROUTE: readonly StopKind[] = ["claim", "claim", "trio", "claim", "guess", "claim", "warp", "boss"];

/** The stops of each planet's flight, in order. No two days fly alike, and The Big One is always last. */
export const ROUTES: Readonly<Record<PlanetId, readonly StopKind[]>> = {
  sun: ["claim", "guess", "claim", "warp", "claim", "trio", "claim", "boss"],
  moon: ["claim", "claim", "guess", "trio", "claim", "claim", "warp", "boss"],
  mars: ["trio", "claim", "claim", "warp", "claim", "guess", "claim", "boss"],
  mercury: ["claim", "warp", "claim", "trio", "claim", "warp", "claim", "boss"],
  jupiter: ["claim", "trio", "claim", "boss", "guess", "claim", "boss"],
  venus: ["trio", "claim", "claim", "warp", "guess", "claim", "trio", "boss"],
  saturn: ["guess", "claim", "claim", "trio", "claim", "warp", "claim", "boss"],
};

export const routeOf = (planet: PlanetId | null): readonly StopKind[] => (planet ? ROUTES[planet] : ROUTE);

/** How many of a kind of stop a route has. */
export const stopsOf = (planet: PlanetId | null, kind: StopKind): number => routeOf(planet).filter((k) => k === kind).length;

/** Which day of the week it is, Sunday 0. */
export const weekday = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();

export const planetOf = (day: string): DayPlanet => DAY_PLANETS[weekday(day)]!;
export const planetBy = (id: PlanetId): DayPlanet => DAY_PLANETS.find((p) => p.id === id)!;
/** What the day is called here, in a sentence: "Troosday", "Thor’s Day". */
export const dayNamed = ({ name }: Pick<DayPlanet, "name">): string => name.toLowerCase().replace(/(^| )[a-z]/g, (m) => m.toUpperCase());

/** The planet's rule, for the title: on Saturn it's about gold stars, which are new on your second flight (`flights`: how many you've landed). */
export const ruleFor = ({ id, rule }: DayPlanet, flights: number): string => (id === "saturn" && flights < 2 ? "New today: gold stars. You get two." : rule);

/** What's said as a stop begins: the planet's rule on the first (`free`: it isn't its day), and a word as the second Time Warp or the second Big One comes up. */
export function ruleAt(planet: PlanetId | null, at: number, stops: readonly { kind: StopKind }[], free = false): string | null {
  if (!planet) return null;
  const { name, place, rule } = planetBy(planet);
  if (at === 0) return free ? `OFF TO ${place}! ${rule.replace("today", "here")}` : `${name}! ${rule}`;
  const kind = stops[at]?.kind;
  const again = stops.slice(0, at).some((s) => s.kind === kind);
  if (planet === "mercury" && kind === "warp" && again) return "Here we go again.";
  return planet === "jupiter" && kind === "boss" && again ? "And the second strike." : null;
}

/** The planets you've flown on their day. */
export const planetsSeen = (days: Record<string, unknown>): Set<PlanetId> => new Set(Object.keys(days).map((day) => planetOf(day).id));
