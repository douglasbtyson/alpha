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
  { id: "sun", name: "SUN DAY", place: "THE SUN", rule: "Ask Oo as often as you like today.", why: "The Sun’s own day. It earned it." },
  { id: "moon", name: "MOON DAY", place: "THE MOON", rule: "It’s dark. Right answers light the way.", why: "The Moon’s day. Explains a lot." },
  { id: "mars", name: "TROOSDAY", place: "MARS", rule: "Oo can’t lie today. Ask it once.", why: "Mars’s day, at least in Spain." },
  { id: "mercury", name: "WHENSDAY", place: "MERCURY", rule: "Two Time Warps. Bring a watch.", why: "Mercury’s day. Just ask France." },
  { id: "jupiter", name: "THOR’S DAY", place: "JUPITER", rule: "Lightning strikes twice: two Big Ones.", why: "Thor’s day. Bring a hammer." },
  { id: "venus", name: "LIE-DAY", place: "VENUS", rule: "Oo only lies today. Ask it anyway.", why: "Venus’s day. All’s fair in love." },
  { id: "saturn", name: "SATURN DAY", place: "SATURN", rule: "Two gold stars today. Spend them well.", why: "Saturn’s day. Hence the rings." },
];

/** The stops of a flight in open space, in order: something quick first, the big story last. */
export const ROUTE: readonly StopKind[] = ["claim", "claim", "trio", "fib", "guess", "claim", "warp", "boss"];

/** The stops of each planet's flight, in order. No two days fly alike, and The Big One is always last. */
export const ROUTES: Readonly<Record<PlanetId, readonly StopKind[]>> = {
  sun: ["claim", "guess", "claim", "warp", "fib", "claim", "trio", "boss"],
  moon: ["claim", "fib", "guess", "trio", "claim", "claim", "warp", "boss"],
  mars: ["trio", "claim", "fib", "warp", "claim", "guess", "claim", "boss"],
  mercury: ["claim", "warp", "claim", "trio", "fib", "warp", "claim", "boss"],
  // (Something quick before each of its two Big Ones: with the long stops in a row, its second half dragged.)
  jupiter: ["claim", "guess", "boss", "claim", "trio", "claim", "boss"],
  venus: ["trio", "claim", "claim", "warp", "guess", "claim", "fib", "boss"],
  saturn: ["guess", "claim", "trio", "claim", "fib", "warp", "claim", "boss"],
};

/**
 * The kind of stop that's a Chicken or Egg instead, on five of the planets, once you've flown enough to
 * meet them (`EGGS_FROM`, flight.ts): never a Troo or Lie, which the gold star and Oo's help go on, nor
 * what the day is about. The other two go without, so it isn't there every morning: on the Sun there's
 * more to ask Oo about, and Jupiter has two Big Ones.
 */
export const EGG_FOR: Readonly<Partial<Record<PlanetId | "open", StopKind>>> = { moon: "guess", mars: "warp", mercury: "fib", venus: "warp", saturn: "guess", open: "guess" };

/**
 * Which of a planet's Troo or Lies is a Smells Fishy instead (0 the first), once you've flown enough to
 * meet them (`FISHY_FROM`, flight.ts): far from its Fix the Fib, which is about finding a bit too. The
 * other days go without: they have a second Time Warp, a lie of your own to tell, or the dark; and the Sun
 * keeps all three of its Troo or Lies, since you can ask Oo about each of them there.
 */
export const FISHY_FOR: Readonly<Partial<Record<PlanetId | "open", number>>> = { mars: 2, jupiter: 2, open: 2 };

/**
 * The planets where Oo tells a Tall Tale, once you've flown long enough for it to know what you've heard
 * (`TALE_FROM`, flight.ts): the three that have neither a Twisted nor a lie of your own to tell, the dark
 * one first of all. It's in the place of the day's Pop the Lie, which it's the grown-up version of.
 */
export const TALE_ON: ReadonlySet<PlanetId> = new Set<PlanetId>(["moon", "mercury", "saturn"]);

/**
 * The kind of stop that's a Twisted instead, on the three planets without a Tall Tale or a lie of your own
 * to tell (from your second week on: `TWISTED_FROM`, flight.ts): its Fix the Fib, which it's the grown-up
 * version of, and whose story it tells; and on Jupiter, which has none, the Ballpark.
 */
export const TWISTED_FOR: Readonly<Partial<Record<PlanetId, StopKind>>> = { sun: "fib", mars: "fib", jupiter: "guess" };

export const routeOf = (planet: PlanetId | null): readonly StopKind[] => (planet ? ROUTES[planet] : ROUTE);

/** How many of a kind of stop a route has; on some one of them is a Chicken or Egg, on some a Troo or Lie is a Smells Fishy, on some another is a Twisted, and on the others there's a Tall Tale. */
export const stopsOf = (planet: PlanetId | null, kind: StopKind): number => (kind === "eggs" ? Number(EGG_FOR[planet ?? "open"] !== undefined) : kind === "fishy" ? Number(FISHY_FOR[planet ?? "open"] !== undefined) : kind === "tale" ? Number(planet !== null && TALE_ON.has(planet)) : kind === "twisted" ? Number(planet !== null && TWISTED_FOR[planet] !== undefined) : routeOf(planet).filter((k) => k === kind).length);

/** Which day of the week it is, Sunday 0. */
export const weekday = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();

export const planetOf = (day: string): DayPlanet => DAY_PLANETS[weekday(day)]!;
export const planetBy = (id: PlanetId): DayPlanet => DAY_PLANETS.find((p) => p.id === id)!;
/** What the day is called here, in a sentence: "Troosday", "Thor’s Day". */
export const dayNamed = ({ name }: Pick<DayPlanet, "name">): string => name.toLowerCase().replace(/(^| )[a-z]/g, (m) => m.toUpperCase());

/** The planet's rule, for the title: on Saturn it's about gold stars, which are new on your second flight (`flights`: how many you've landed). */
export const ruleFor = ({ id, rule }: DayPlanet, flights: number): string => (id === "saturn" && flights < 2 ? "New: gold stars, for when you’re sure." : rule);

/** What's said as a stop begins: the planet's rule on the first (`free`: it isn't its day), and a word as the second Time Warp, the second Big One or your turn to lie comes up. */
export function ruleAt(planet: PlanetId | null, at: number, stops: readonly { kind: StopKind }[], free = false): string | null {
  if (!planet) return null;
  const { name, place, rule } = planetBy(planet);
  if (at === 0) return free ? `OFF TO ${place}! ${rule.replace("today", "here")}` : `${name}! ${rule}`;
  const kind = stops[at]?.kind;
  const again = stops.slice(0, at).some((s) => s.kind === kind);
  if (planet === "mercury" && kind === "warp" && again) return "Here we go again.";
  if (kind === "bend") return "Oo’s lied all day. Payback time.";
  return planet === "jupiter" && kind === "boss" && again ? "And the second strike." : null;
}

/** The planets you've flown on their day. */
export const planetsSeen = (days: Record<string, unknown>): Set<PlanetId> => new Set(Object.keys(days).map((day) => planetOf(day).id));
