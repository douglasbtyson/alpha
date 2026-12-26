import { describe, expect, it } from "vitest";
import { BUILT_IN, asSaid, flipped, jokeOf, secondRound, storiesOf, storyOf, tellingOf, toldAgain, toldAs, withKinds } from "../src/lib/troolies/deck";
import { fibsOf } from "../src/lib/troolies/fib";
import { DAY_PLANETS, ROUTE, ROUTES, dayNamed, planetBy, planetOf, planetsSeen, ruleAt, ruleFor, stopsOf, type PlanetId } from "../src/lib/troolies/days";
import { LINES, nextOf, stampFor, takeTurnsFrom, turnsSoFar, voiceOf, type LineKind } from "../src/lib/troolies/lines";
import { AHEAD, EGGS_FROM, FIRST_DAY, KEEP, REMATCH_FROM, comingUp, dailyFlight, dayAfter, dayInText, dayOf, daysBetween, dealt, fliesOn, flightNumber, freeFlight, freePlanet, gently, inPlayOrder, inSeason, isRematch, known, monthOf, nextFlight, numberTold, quarry, rushClaims, lastTime, steered, seedOf, shortDay, shuffled, stopsBefore, unstreaked, untoldOf, whoseFlight, withRematch, type Untold, type Met } from "../src/lib/troolies/flight";
import { RUSH, SCORE, afterAnswer, answer, armed, ask, blown, bombPays, boom, bossPays, canAsk, canRush, coming, finalScore, canStar, darkness, homeUnused, inARow, isDark, isStarred, jokeMs, landed, lastStar, lockIn, multiplier, onTheBomb, passes, perfect, rushAnswer, rushLate, rushOver, spheresLit, starWas, starWorth, startRun, startRush, stopDone, tipOn, tipsFor, warpAlmost, warpClose, warpPoints, warpReach, wildest, withStar, type Run } from "../src/lib/troolies/game";
import { starsIn } from "../src/lib/troolies/figures";
import { LANDINGS } from "../src/lib/troolies/landings";
import { bossSpots, evenWidth, footOf, inTwo, layoutFor, lineWidth, LINKS, printSize, saidIn, pointsBeside, shotHeight, trioTops, claimSize, COLUMN, LIGHTER, NOTE, noteSize, PAGE, PRINT, SHOT, wordsSize, wordWidth } from "../src/lib/troolies/layout";
import { FLY, appOpacity, appScale, cameFrom, cardGrew, closeTroolies, closesOn, gameOpacity, onTroolies, openTroolies, outAt, titleAt, trooliesOpen, wayOut } from "../src/lib/troolies/panel";
import { PHOTO, onPhoto, photoOf, wantPhoto } from "../src/lib/troolies/photos";
import { EMPTY, afterFlight, afterRush, afterStop, givenUp, gridOf, landLeft, rankOf, RANKS, landedOn, readProgress, resumed, streakNow, withOpen, type Progress } from "../src/lib/troolies/progress";
import { unstranded } from "../src/lib/troolies/quotes";
import { answerText, askText, commas, dareOf, flightText, rushText } from "../src/lib/troolies/share";
import { GLOBE, NEAR_AT, WARP, cornerOf, cornerPose, flickAhead, flickSide, flickUp, labeledYears, leanOf, makeShards, makeShells, nearness, outOfStep, overTurn, pointsPerYear, starAt, starNear, startYear, turnToFront, yearAfter } from "../src/lib/troolies/space";
import { DAY_LINES, realLine, tagline } from "../src/lib/troolies/taglines";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { OverallRating } from "../src/lib/types";
import { headlineOf, type Boss, type Claim, type Deck, type Story, type Trio } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const src = { name: "S", url: "https://s.example/a" };
const told = (id: string) => ({ id, emoji: "🦈", topic: "nature" as const, punch: "P.", story: "The true story.", source: src });
const claim = (i: number, over: Partial<Claim> = {}): Omit<Claim, "kind"> => ({ ...told(`c${i}`), say: `Claim ${i}.`, troo: i % 2 === 0, level: ((i % 3) + 1) as 1 | 2 | 3, ...(i % 2 ? { trick: "madeup" as const } : {}), ...over });
const trio = (i: number): Omit<Trio, "kind"> => ({ ...told(`t${i}`), title: `Trio ${i}`, says: [{ text: "a" }, { text: "b", lie: true }, { text: "c" }], trick: "old", level: 2 });
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
/** How wide Helvetica Bold's letters are, in thousandths of their size: not the iPhone's own, but near them. */
const HELVETICA = new Map(
  Object.entries({ 0: "\u2060", 278: " \u00a0Iijl’‘,./", 333: "ft!()-:;", 389: "r", 500: "z“”", 611: "FLTZ?bdghnopqu", 667: "EPSVXY", 722: "ABCDHKNRU&", 778: "GOQw", 833: "M", 889: "m%", 944: "W" }).flatMap(([w, letters]) => [...letters].map((c) => [c, Number(w) / 1000] as const)),
);
/** The lines a text falls into in a room that wide, each as wide as it is (in shares of the letters' size). */
function linesIn(text: string, room: number): number[] {
  const wide = (s: string) => [...s].reduce((n, c) => n + (HELVETICA.get(c) ?? 0.556), 0);
  const lines: string[] = [""];
  for (const word of text.split(" ")) {
    const both = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && wide(both) > room) lines.push(word);
    else lines[lines.length - 1] = both;
  }
  return lines.map(wide);
}
const boss = (i: number): Omit<Boss, "kind"> => ({ ...told(`b${i}`), title: `Boss ${i}`, intro: "I.", dare: { at: 1, ask: "Which?" }, steps: asks("?"), won: "W.", again: { intro: "Again.", steps: asks("Again?"), punch: "P2.", story: "The rest of it." } });
const asks = (ask: string) => many(3, () => ({ ask, options: ["x", "y"], right: 1, because: "z" })) as unknown as Boss["steps"];
const deck: Deck = withKinds({
  claims: [...many(26, (i) => claim(i)), ...many(12, (i) => claim(60 + i, { fib: { say: "One [a] and [b|c] and [d]." } })), claim(90, { months: [12] }), claim(91, { months: [12] }), claim(92, { months: [10] })],
  trios: many(20, trio),
  warps: many(12, (i) => ({ ...told(`w${i}`), say: "When?", year: 1990, from: 1950, to: 2026 })),
  guesses: many(12, (i) => ({ ...told(`g${i}`), say: "How many?", n: 300, unit: "things", from: 1, to: 10_000 })),
  bosses: many(12, boss),
});
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const kindsOf = (stops: readonly { kind: string }[]) => stops.map((s) => s.kind);
/** What any flight's stops are like, in whatever order: a Troo or Lie first, The Big One last, a couple of Troo or Lies at least, and nothing else more than twice, or twice running. */
const soundRoute = (kinds: readonly string[], what?: string) => {
  expect([kinds[0], kinds.at(-1)], what).toEqual(["claim", "boss"]);
  for (const kind of new Set(kinds)) if (kind !== "claim") expect(kinds.filter((k) => k === kind).length, `${what} ${kind}`).toBeLessThanOrEqual(2);
  expect(kinds.filter((k) => k === "claim").length, what).toBeGreaterThanOrEqual(2);
  expect(kinds.filter((k, i) => i && k !== "claim" && k === kinds[i - 1]), what).toEqual([]);
};

describe("picking a Troolies flight", () => {
  it("counts flights by the iPhone's own calendar day", () => {
    expect(dayOf(new Date(2026, 11, 24, 23, 59))).toBe("2026-12-24");
    expect(daysBetween("2026-12-24", "2027-01-01")).toBe(8);
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(2);
    expect(flightNumber(FIRST_DAY)).toBe(1);
    expect(flightNumber("2026-12-31")).toBe(8);
    expect(flightNumber("2020-01-01")).toBe(1);
  });
  it("gives everyone the same flight each day, along its planet's own route, and a different one the next", () => {
    const a = dailyFlight(deck, "2027-01-05");
    for (const p of DAY_PLANETS) {
      const day = addDays("2027-01-03", DAY_PLANETS.indexOf(p));
      expect(kindsOf(dailyFlight(deck, day))).toEqual([...ROUTES[p.id]]);
      // Something to answer at once, and always a Big One to land with.
      expect(ROUTES[p.id].at(-1)).toBe("boss");
      expect(ROUTES[p.id].length).toBeGreaterThanOrEqual(7);
      expect(ROUTES[p.id].length).toBeLessThanOrEqual(8);
    }
    expect(new Set(Object.values(ROUTES).map(String)).size).toBe(7);
    expect(dailyFlight(deck, "2027-01-05").map((s) => s.id)).toEqual(a.map((s) => s.id));
    expect(dailyFlight(deck, "2027-01-06").map((s) => s.id)).not.toEqual(a.map((s) => s.id));
    expect(new Set(a.map((s) => s.id)).size).toBe(8);
  });
  it("deals the stories in the deck's order the first time through, so new ones added at its end change nothing before them", () => {
    const list = many(10, (i) => ({ id: `x${i}` }));
    expect(many(3, (n) => dealt(list, n * 3, 3, "s").map((s) => s.id)).flat()).toEqual(["x0", "x1", "x2", "x3", "x4", "x5", "x6", "x7", "x8"]);
    const longer = [...list, { id: "a-new-one" }, { id: "another" }];
    for (let n = 0; n < 3; n++) expect(dealt(longer, n * 3, 3, "s")).toEqual(dealt(list, n * 3, 3, "s"));
    // The second time through, the order is new.
    expect(dealt(list, 10, 10, "s")).not.toEqual(list);
  });
  it("brings no story back until seven eighths of the others have had their turn, in a new order each time", () => {
    const list = many(40, (i) => ({ id: `x${i}` }));
    const rounds = many(6, (r) => dealt(list, r * 40, 40, "s").map((s) => s.id));
    expect(new Set(rounds.map(String)).size).toBe(6);
    for (const r of rounds) expect(new Set(r).size).toBe(40);
    for (let r = 1; r < 6; r++) for (const [i, id] of rounds[r]!.entries()) expect(40 - rounds[r - 1]!.indexOf(id) + i).toBeGreaterThan(35);
    // So someone who flies every day's flight has more than three weeks without any of them.
    const met: Record<string, Met> = {};
    let day = FIRST_DAY;
    let soonest = Infinity;
    for (let i = 0; i < 150; i++, day = dayAfter(day))
      for (const s of dailyFlight(BUILT_IN, day, null, met)) {
        const m = met[s.id];
        // (Oo's tale of a Big One you've met has its own test, and so has a Twisted.)
        if (m && s.kind !== "tale" && s.kind !== "twisted") soonest = Math.min(soonest, daysBetween(m.last, day));
        Object.assign(met, afterStop({ ...EMPTY, met }, s, true, day).met);
      }
    expect(soonest).toBeGreaterThan(21);
  });
  it("once every story has been met, trades one you've only just had for the one from longest ago", () => {
    const day = "2027-01-05";
    const own = dailyFlight(deck, day);
    const all = Object.fromEntries(storiesOf(deck).map((s) => [s.id, { n: 1, ok: 1, last: "2026-12-08" }]));
    for (const [i, had] of own.entries()) {
      // (The same kind; and for a Troo or Lie, the same answer, and none that flies as a Fix the Fib.)
      const pool: readonly Story[] = had.kind === "fib" ? fibsOf(deck) : storiesOf(deck);
      const old = pool.filter((s) => s.kind === had.kind && !s.months && !own.some((x) => x.id === s.id) && (s.kind !== "claim" || (!s.fib && s.troo === (had as Claim).troo))).at(-1)!;
      const met = { ...all, [had.id]: { n: 1, ok: 1, last: "2027-01-02" }, [old.id]: { n: 1, ok: 0, last: "2026-12-01" } };
      const mine = dailyFlight(deck, day, null, met);
      expect(mine.some((s) => s.id === had.id), had.id).toBe(false);
      expect(mine.some((s) => s.id === old.id), old.id).toBe(true);
      // One that's had its rest keeps its place, for everyone to have the same flight.
      expect(dailyFlight(deck, day, null, { ...all, [old.id]: { n: 1, ok: 0, last: "2026-11-01" } })[i]!.id).toBe(had.id);
    }
  });
  it("goes through every story before one comes around again", () => {
    const list = many(12, (i) => ({ id: `x${i}` }));
    const seen = many(3, (n) => dealt(list, n * 4, 4, "s")).flat();
    expect(new Set(seen.map((s) => s.id)).size).toBe(12);
    // Never the same story twice in one day, also where one round meets the next.
    const odd = many(7, (i) => ({ id: `y${i}` }));
    for (let n = 0; n < 60; n++) expect(new Set(dealt(odd, n * 4, 4, "z").map((s) => s.id)).size).toBe(4);
    expect(dealt([], 3, 2, "e")).toEqual([]);
    // Each day goes on where the day before stopped, though no two days take the same number of each kind.
    for (const kind of ["claim", "fib", "trio", "warp", "guess", "boss"] as const) {
      expect(stopsBefore(0, kind)).toBe(0);
      for (let n = 0; n < 30; n++) expect(stopsBefore(n + 1, kind) - stopsBefore(n, kind)).toBe(stopsOf(planetOf(addDays(FIRST_DAY, n)).id, kind));
    }
  });
  it("never has all its claims with the same answer, and puts easier ones first", () => {
    for (let n = 0; n < 40; n++) {
      const day = addDays("2027-01-01", n);
      const claims = dailyFlight(deck, day).filter((s): s is Claim => s.kind === "claim");
      expect(claims).toHaveLength(stopsOf(planetOf(day).id, "claim"));
      expect(new Set(claims.map((s) => s.troo)).size).toBe(2);
      expect(claims.map((s) => s.level)).toEqual([...claims.map((s) => s.level)].sort());
    }
  });
  it("keeps a season's stories for its season", () => {
    const ids = (day: string) => dailyFlight(deck, day).map((s) => s.id);
    expect(ids("2026-12-24").some((id) => id === "c90" || id === "c91")).toBe(true);
    // Christmas is over once it's over, not when the month is.
    for (let n = 0; n < 60; n++) expect(ids(addDays("2026-12-26", n)).some((id) => ["c90", "c91", "c92"].includes(id))).toBe(false);
    expect(["2026-11-30", "2026-12-01", "2026-12-25", "2026-12-26", "2026-12-31", "2027-01-01"].map(monthOf)).toEqual([11, 12, 12, 1, 1, 1]);
  });
  it("opens with this week's news when there is some, and at most two of its claims", () => {
    const fresh = withKinds({ claims: many(5, (i) => claim(i, { id: `n${i}`, fresh: true })), trios: [{ ...trio(0), id: "nt", fresh: true }], warps: [], bosses: [{ ...boss(0), id: "nb", fresh: true }] });
    const f = dailyFlight(deck, "2027-02-01", fresh);
    expect(f.at(-1)!.id).toBe("nb");
    expect(f.flatMap((s) => (s.kind === "claim" ? [Boolean(s.fresh)] : []))).toEqual([true, true, false]);
    expect(f.find((s) => s.kind === "trio")!.id).toBe("nt");
    expect(kindsOf(f)).toEqual([...ROUTES.moon]);
  });
  it("puts one you haven't had in place of one you have, with the same answer, and leaves the rest of the day alone", () => {
    const day = "2027-01-05";
    const plain = dailyFlight(deck, day);
    for (const had of plain) {
      const met = { [had.id]: { n: 1, ok: 1, last: "2027-01-02" } };
      const mine = dailyFlight(deck, day, null, met);
      expect(kindsOf(mine)).toEqual(kindsOf(plain));
      const instead = mine.filter((s) => !plain.includes(s));
      expect(instead).toHaveLength(1);
      expect(plain.filter((s) => !mine.includes(s))).toEqual([had]);
      if (had.kind === "claim") expect((instead[0] as Claim).troo).toBe(had.troo);
      // The same goes for one you were told earlier that day, in a Rush. (The flight you're on is kept as it was dealt: `withOpen`.)
      expect(dailyFlight(deck, day, null, { [had.id]: { n: 1, ok: 1, last: day } })).toEqual(mine);
    }
    // With everything met, the day's own come around again (The Big One with its second round).
    const all = Object.fromEntries(storiesOf(deck).map((s) => [s.id, { n: 1, ok: 1, last: "2027-01-02" }]));
    expect(dailyFlight(deck, day, null, all)).toEqual(plain.map((s) => (s.kind === "boss" ? secondRound(s) : s)));
  });
  it("doesn't retell on the day's flight what a Rush or a free flight told you minutes before", () => {
    // Somebody months in, who has met everything there is; before each day's flight they play a Rush, and fly free.
    const long = Object.fromEntries(storiesOf(BUILT_IN).map((s, i) => [s.id, { n: 1, ok: 1, last: `2027-0${2 + (i % 3)}-1${i % 9}` }]));
    for (let i = 0; i < 28; i++) {
      const day = `2027-06-${String(i + 1).padStart(2, "0")}`;
      const today = dailyFlight(BUILT_IN, day, null, long).map((s) => s.id);
      const rand = seeded(i);
      const soon = comingUp(BUILT_IN, day, long);
      const told = [...rushClaims(BUILT_IN, { met: long, month: 6, rand, soon, today: day }).slice(0, 15), ...freeFlight(BUILT_IN, { met: long, month: 6, rand, soon, today: day })].map((s) => s.id);
      expect(told.filter((id) => today.includes(id)), day).toEqual([]);
      const after = dailyFlight(BUILT_IN, day, null, { ...long, ...Object.fromEntries(told.map((id) => [id, { n: 2, ok: 2, last: day }])) });
      expect(after.filter((s) => told.includes(s.id)).map((s) => s.id), day).toEqual([]);
    }
  }, 30_000);
  it("has a first-ever flight open with a Troo or Lie, whatever the day's route", () => {
    const a = dailyFlight(deck, "2027-01-05");
    expect(a[0]!.kind).toBe("trio");
    expect(gently(a)[0]).toBe(a.find((s) => s.kind === "claim"));
    // All but a Ballpark, and the Fix the Fib as the Troo or Lie it also is: the first flight is the game at its plainest.
    expect(kindsOf(a)).toEqual(expect.arrayContaining(["guess", "fib"]));
    const plain = known(a, 0);
    expect(plain.map((s) => s.id)).toEqual(a.map((s) => s.id));
    expect(kindsOf(plain)).toEqual(kindsOf(a).map((k) => (k === "fib" ? "claim" : k)));
    expect([...gently(a)].sort((x, y) => plain.indexOf(x) - plain.indexOf(y))).toEqual(plain.filter((s) => s.kind !== "guess"));
    expect(gently([])).toEqual([]);
    // On Thor's Day, with one Big One: the last.
    const thor = dailyFlight(deck, "2026-12-31");
    expect(kindsOf(thor).filter((k) => k === "boss")).toHaveLength(2);
    expect(kindsOf(gently(thor)).filter((k) => k === "boss")).toEqual(["boss"]);
    expect(gently(thor).at(-1)).toBe(thor.at(-1));
  });
  it("flies free to a planet you've flown on its day, or into open space, and never to the same one twice in a row", () => {
    const rand = seeded(6);
    expect(freePlanet({}, rand)).toBeNull();
    const days = { "2026-12-24": 1, "2026-12-28": 1 };
    expect(new Set(many(40, () => freePlanet(days, rand)))).toEqual(new Set([null, "jupiter", "moon"]));
    expect(new Set(many(40, () => freePlanet(days, rand, "moon")))).toEqual(new Set([null, "jupiter"]));
    // After the first-ever flight, which is nowhere yet, the first free one goes to its planet.
    expect(freePlanet({ "2026-12-24": 1 }, rand, null)).toBe("jupiter");
    for (const p of DAY_PLANETS) expect(kindsOf(freeFlight(deck, { met: {}, month: 1, rand, planet: p.id }))).toEqual([...ROUTES[p.id]]);
  });
  it("flies free with stories you haven't met first, then ones you missed, and never spoils the day's", () => {
    const met: Record<string, Met> = {};
    for (let i = 0; i < 22; i++) met[`c${i}`] = { n: 1, ok: i === 3 ? 0 : 1, last: "2027-01-01" };
    const soon = comingUp(deck, "2027-01-05", met, 1);
    const f = freeFlight(deck, { met, month: 1, rand: seeded(4), soon });
    expect(kindsOf(f).sort()).toEqual([...ROUTE].sort());
    expect(f.some((s) => soon.has(s.id))).toBe(false);
    const order = inPlayOrder(deck.claims, { met, rand: seeded(1) }).map((s) => s.id);
    expect(order.indexOf("c3")).toBeGreaterThan(order.indexOf("c25"));
    expect(order.indexOf("c3")).toBeLessThan(order.indexOf("c4"));
    // Of the new ones, those still to come in the days' flights go last, the furthest off first.
    const ahead = new Map([["c22", 9], ["c23", 15]]);
    const later = inPlayOrder(deck.claims, { met, rand: seeded(1), soon: ahead }).map((s) => s.id);
    expect(later.indexOf("c23")).toBeGreaterThan(Math.max(later.indexOf("c24"), later.indexOf("c25")));
    expect(later.indexOf("c22")).toBe(later.indexOf("c23") + 1);
    expect(later.indexOf("c3")).toBe(later.indexOf("c22") + 1);
  });
  it("knows how soon each story flies, three weeks ahead, and keeps a Rush off the next week's", () => {
    const soon = comingUp(deck, "2027-01-04");
    for (const s of dailyFlight(deck, "2027-01-04")) expect(soon.get(s.id)).toBe(0);
    for (const s of dailyFlight(deck, "2027-01-06")) expect(soon.get(s.id)).toBeLessThanOrEqual(2);
    expect(Math.max(...soon.values())).toBeLessThan(KEEP);
    const claims = rushClaims(deck, { met: {}, month: 1, rand: seeded(3), soon: new Map([["c1", 0], ["c2", AHEAD - 1], ["c3", AHEAD]]) }).map((c) => c.id);
    expect([claims.includes("c1"), claims.includes("c2"), claims.includes("c3")]).toEqual([false, false, true]);
  });
  it("opens a free flight with a rematch: the claim that has fooled you every time, the longest ago", () => {
    const met: Record<string, Met> = { c4: { n: 1, ok: 0, last: "2027-01-04" }, c7: { n: 2, ok: 0, last: "2027-01-02" }, c9: { n: 2, ok: 1, last: "2027-01-01" }, c11: { n: 1, ok: 0, last: "2027-01-05" } };
    for (let seed = 1; seed < 12; seed++) {
      const f = freeFlight(deck, { met, month: 1, rand: seeded(seed), day: "2027-01-05" });
      expect(f[0]!.id).toBe("c7");
      expect(kindsOf(f).sort()).toEqual([...ROUTE].sort());
      expect(new Set(f.map((s) => s.id)).size).toBe(f.length);
      // The four claims still aren't all the same answer.
      expect(new Set(f.flatMap((s) => (s.kind === "claim" ? [s.troo] : []))).size).toBe(2);
    }
    // One coming up in the day's flight is left for it, and one that fooled you today waits for another day.
    expect(freeFlight(deck, { met, month: 1, rand: seeded(2), soon: new Map([["c7", 0]]), day: "2027-01-05" })[0]!.id).toBe("c4");
    expect(freeFlight(deck, { met: { c11: met.c11! }, month: 1, rand: seeded(2), day: "2027-01-05" }).some((s) => s.id === "c11")).toBe(false);
    expect([met.c7, met.c9, met.c11, undefined].map((m) => isRematch(m, "2027-01-05"))).toEqual([true, false, false, false]);
    expect(["2026-12-31", "2027-02-28", "2028-02-28"].map(dayAfter)).toEqual(["2027-01-01", "2027-03-01", "2028-02-29"]);
  });
  it("brings back a story that fooled you, one a day: the longest ago, some days later, and told whichever way keeps the day's answers as they were", () => {
    const day = "2027-01-20";
    const stops = dailyFlight(deck, day);
    const claimsOf = (list: readonly Story[]) => list.filter((s): s is Claim => s.kind === "claim");
    const aboard = claimsOf(stops);
    const spare = deck.claims.filter((s) => !s.fib && !s.months && !stops.some((x) => x.id === s.id));
    const [a, b, c, d] = [spare.find((s) => s.troo)!, spare.find((s) => !s.troo)!, spare.filter((s) => s.troo)[1]!, spare.filter((s) => s.troo)[2]!];
    const met: Record<string, Met> = { [a.id]: { n: 1, ok: 0, last: "2027-01-12" }, [b.id]: { n: 1, ok: 0, last: "2027-01-05" }, [c.id]: { n: 2, ok: 1, last: "2027-01-02" }, [d.id]: { n: 1, ok: 0, last: "2027-01-19" } };
    const on = (known: Record<string, Met>, flights = REMATCH_FROM, from: readonly Story[] = stops) => withRematch(from, deck, { met: known, day, flights });
    // The one from longest ago, and only that one; not one you've won back, nor one from yesterday.
    const got = on(met);
    const came = got.flatMap((s, i) => (s !== stops[i] ? [{ s, i }] : []));
    expect(came.map(({ s }) => s.id)).toEqual([b.id]);
    expect(kindsOf(got)).toEqual(kindsOf(stops));
    // Never in place of the last Troo or Lie: a gold star still in hand has to go there.
    expect(came[0]!.i).toBeLessThan(stops.indexOf(aboard.at(-1)!));
    expect(new Set(claimsOf(got).map((s) => s.troo)).size).toBe(2);
    expect(on({ [d.id]: met[d.id]!, [c.id]: met[c.id]! })).toEqual(stops);
    // Not yet in your first flights; and not one that's aboard already, or told by a Ballpark that is.
    expect(on(met, REMATCH_FROM - 1)).toEqual(stops);
    expect(on({ [aboard[0]!.id]: { n: 1, ok: 0, last: "2027-01-02" } })).toEqual(stops);
    const guess = { ...deck.guesses[0]!, of: b.id };
    expect(on({ [b.id]: met[b.id]! }, REMATCH_FROM, stops.map((s) => (s.kind === "guess" || s.kind === "trio" ? guess : s))).map((s) => s.id)).not.toContain(b.id);
    // The week's news and the season's stories keep their seats.
    const all = stops.map((s) => (s.kind === "claim" ? { ...s, fresh: true } : s));
    expect(on(met, REMATCH_FROM, all)).toEqual(all);
    expect([lastTime(day, day), lastTime("2027-01-19", day), lastTime("2026-12-28", day)]).toEqual(["earlier today", "yesterday", "on Dec 28"]);
  });
  it("has a Big One you've met come around with its second round, and then with its first again", () => {
    const day = "2027-02-10";
    const [had] = dailyFlight(deck, day).filter((s): s is Boss => s.kind === "boss");
    expect(had!.first).toBeUndefined();
    const on = (n: number, last: string) => dailyFlight(deck, day, null, { ...Object.fromEntries(deck.bosses.map((s) => [s.id, { n, ok: 0, last }])) }).find((s): s is Boss => s.kind === "boss")!;
    const again = on(1, "2027-01-10");
    expect(again).toMatchObject({ intro: "Again.", punch: "P2.", first: { intro: "I." } });
    expect(again.steps[0].ask).toBe("Again?");
    expect(on(2, "2027-01-10").first).toBeUndefined();
    // Met on the day itself, it stays as it was while the day's flight is flown.
    expect(on(1, day).first).toBeUndefined();
    // On a free flight, too, wherever it goes.
    const met = Object.fromEntries(deck.bosses.map((s) => [s.id, { n: 1, ok: 1, last: "2027-01-10" }]));
    const how = { met, month: 2, rand: seeded(5) };
    const free = freeFlight(deck, { ...how, day });
    expect((free.at(-1) as Boss).first).toBeDefined();
    expect((steered(free, deck, "nature", how).at(-1) as Boss).first).toBeDefined();
    // It's kept as it was told, for a flight left partway; and a friend gets the first round's best question either way.
    expect(toldAs(tellingOf(again), (id) => storyOf(deck, id))).toEqual(again);
    expect(toldAs(tellingOf(had!), (id) => storyOf(deck, id))).toEqual(had);
    expect(askText(again)).toBe(askText(again.first!));
    expect(answerText(again)).toBe(answerText(again.first!));
  });
  it("never names a day for a hidden star that isn't on that day's flight, for somebody who flies them all", () => {
    const met: Record<string, Met> = {};
    const promised: Record<string, string[]> = {};
    const rand = seeded(11);
    let asked = 0;
    for (let i = 0, day = FIRST_DAY; i < 75; i++, day = dayAfter(day)) {
      const stops = dailyFlight(BUILT_IN, day, null, met);
      for (const id of promised[day] ?? []) expect(stops.map((s) => s.id), `${id} on ${day}`).toContain(id);
      for (const s of stops) met[s.id] = { n: 1, ok: 1, last: day };
      const hidden = storiesOf(BUILT_IN).filter((s) => !met[s.id]);
      for (let k = 0; k < 8; k++) {
        const s = hidden[Math.floor(rand() * hidden.length)]!;
        const on = fliesOn(BUILT_IN, s.id, day, met);
        if (on) (promised[on] ??= []).push(s.id);
        if (on) asked++;
      }
    }
    expect(asked).toBeGreaterThan(20);
    // (Hundreds of days are flown here: a busy computer needs longer than the usual five seconds.)
  }, 30_000);
  it("tells about half of the rematches turned around, in any seat but the last, so neither gives the answer away", () => {
    const turned = [0, 0];
    const seats = new Set<number>();
    const answers = (list: readonly Story[]) => list.flatMap((s) => (s.kind === "claim" ? [s.troo] : []));
    for (let i = 0, on = "2027-03-01"; i < 600; i++, on = dayAfter(on)) {
      const stops = dailyFlight(BUILT_IN, on);
      const fooled = BUILT_IN.claims.filter((s) => !s.months && !stops.some((x) => x.id === s.id))[(i * 7) % 100]!;
      const mine = withRematch(stops, BUILT_IN, { met: { [fooled.id]: { n: 1, ok: 0, last: "2027-02-20" } }, day: on, flights: 20 });
      const at = mine.findIndex((s) => s.id === fooled.id);
      if (at < 0) continue;
      // (Its answer is that of the one whose seat it has.)
      expect(answers(mine), on).toEqual(answers(stops));
      const nth = answers(stops.slice(0, at)).length;
      expect(nth, on).toBeLessThan(answers(stops).length - 1);
      seats.add(nth);
      turned[(mine[at] as Claim).flipped ? 1 : 0]!++;
    }
    const share = turned[1]! / (turned[0]! + turned[1]!);
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.6);
    expect(seats.size).toBeGreaterThan(1);
  });
  it("takes you to a hidden star's story: on this week's flights if it's there, else on a free one with it on board", () => {
    const today = "2027-01-05";
    // (Thor's Day has two Big Ones, and the news only ever takes the last one's place.)
    const soon = dailyFlight(deck, "2027-01-07").find((s) => s.kind === "boss")!;
    expect(fliesOn(deck, soon.id, today)).toBe("2027-01-07");
    expect(fliesOn(deck, dailyFlight(deck, "2027-01-07").at(-1)!.id, today)).toBeNull();
    expect(fliesOn(deck, "nope", today)).toBeNull();
    // Not promised: what this week's news may push off a day's flight. Whatever is promised flies, with news or without.
    const later = [0, 3, 4].map((i) => dailyFlight(deck, "2027-01-07")[i]!);
    expect(kindsOf(later)).toEqual(["claim", "claim", "trio"]);
    expect(later.map((x) => fliesOn(deck, x.id, today))).toEqual([null, null, null]);
    const news = (troo: boolean) => withKinds({ claims: [1, 2].map((i) => claim(900 + i, { troo, fresh: true })), trios: [{ ...trio(900), fresh: true }], warps: [], bosses: [{ ...boss(900), fresh: true }] });
    for (const x of storiesOf(deck)) {
      const day = fliesOn(deck, x.id, today);
      if (day) for (const n of [null, news(true), news(false)]) expect(dailyFlight(deck, day, n).map((s) => s.id)).toContain(x.id);
    }
    // Landed past midnight, the next flight is the one of the day it is now.
    expect([nextFlight(today, today), nextFlight(today, "2027-01-06"), nextFlight(today, "2027-01-09")]).toEqual(["2027-01-06", "2027-01-06", "2027-01-09"]);
    expect([today, "2027-01-06", "2027-01-09"].map((day) => whoseFlight(day, today))).toEqual(["today’s", "tomorrow’s", "Saturday’s"]);
    expect([FIRST_DAY, "2027-01-05"].map(shortDay)).toEqual(["DEC 24", "JAN 5"]);
    expect([FIRST_DAY, "2027-01-05"].map(dayInText)).toEqual(["Dec 24", "Jan 5"]);
    // One of each kind, whatever else is on it, and still with a story at every stop, none of them twice.
    for (const id of ["c20", "t5", "w3", "g4", "b4"]) {
      const f = freeFlight(deck, { met: {}, month: 1, rand: seeded(3), day: today, hidden: storyOf(deck, id)! });
      expect(kindsOf(f).sort()).toEqual([...ROUTE].sort());
      expect(f.filter((x) => x.id === id)).toHaveLength(1);
      expect(new Set(f.map((x) => x.id)).size).toBe(f.length);
    }
    // What there is to hunt: a lie of that kind, one you haven't met first, never one that's on its way in the days' flights.
    const lies = storiesOf(deck).filter((x): x is Claim | Trio => (x.kind === "claim" || x.kind === "trio") && x.trick === "madeup");
    const hunt = (met: Record<string, Met>, soon?: Map<string, number>) => quarry(deck, "madeup", { met, month: 1, rand: seeded(2), soon });
    expect(lies).toContain(hunt({}));
    const [left, ...known] = lies;
    expect(hunt(Object.fromEntries(known.map((x) => [x.id, { n: 1, ok: 1, last: "2026-12-30" }])))).toBe(left);
    expect(hunt({}, new Map(known.map((x) => [x.id, 1])))).toBe(left);
    expect(hunt({}, new Map(lies.map((x) => [x.id, 1])))).toBeNull();
    // A hunted lie is somewhere along the way: never the first of its kind when there's another, and not always in the same place.
    for (const id of ["c21", "t5"]) {
      const quarry = storyOf(deck, id)!;
      const at = [1, 2, 3, 4, 5, 6].map((n) => {
        const f = freeFlight(deck, { met: {}, month: 1, rand: seeded(n), day: today, hidden: quarry });
        expect(kindsOf(f).sort()).toEqual([...ROUTE].sort());
        expect(f.filter((x) => x.id === id)).toHaveLength(1);
        expect(f[0]!.id).not.toBe(id);
        return f.filter((x) => x.kind === quarry.kind).indexOf(quarry);
      });
      if (stopsOf(null, quarry.kind) > 1) expect(Math.min(...at), id).toBeGreaterThan(0);
      if (quarry.kind === "claim") expect(new Set(at).size).toBeGreaterThan(1);
    }
  });
  it("flies to a corner of the sky: every stop about it, as far as there are stories, with nothing twice", () => {
    const month = 4;
    for (const topic of TOPIC_IDS) {
      const own = storiesOf(BUILT_IN).filter((s) => s.topic === topic && inSeason(s, month));
      for (const n of [1, 2, 3]) {
        const how = { met: {}, month, rand: seeded(n) };
        // (As it is before Chicken or Eggs, and with one in place of its Ballpark.)
        const dealt = known(freeFlight(BUILT_IN, how), n === 1 ? EGGS_FROM - 1 : EGGS_FROM);
        const stops = steered(dealt, BUILT_IN, topic, how);
        expect(stops.length, topic).toBe(dealt.length);
        expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length);
        // With everything still new, there's something about it for every stop but The Big One, which it may not have.
        expect(stops.slice(0, -1).filter((s) => s.topic !== topic).map((s) => s.id), topic).toEqual([]);
        if (own.some((s) => s.kind === "boss")) expect(stops.at(-1)!.topic).toBe(topic);
        soundRoute(kindsOf(stops), topic);
        // Still a mix of troo and lies. (Two next to a Smells Fishy may be alike.)
        const answers = stops.filter((s) => s.kind === "claim").map((s) => s.troo);
        if (answers.length > 2) expect(new Set(answers).size, topic).toBe(2);
      }
    }
    // The ones you haven't met first, and a story that's already about it stays.
    const how = { met: {} as Record<string, Met>, month, rand: seeded(5) };
    const space = storiesOf(BUILT_IN).filter((s) => s.topic === "space" && s.kind === "claim" && inSeason(s, month));
    const left = space.slice(3, 9);
    for (const s of space) if (!left.includes(s)) how.met[s.id] = { n: 1, ok: 1, last: "2026-12-30" };
    const dealt = freeFlight(BUILT_IN, { ...how, met: {} }).map((s) => (s.topic === "space" ? storiesOf(BUILT_IN).find((x) => x.kind === s.kind && x.topic === "history")! : s));
    const stops = steered(dealt, BUILT_IN, "space", how);
    for (const s of stops) if (s.kind === "claim" || s.kind === "fib") expect(left.map((x) => x.id)).toContain(s.id);
    expect(steered(stops, BUILT_IN, "space", how)).toEqual(stops);
  });
  it("doesn't let you win with one button where a corner has nothing but lies left", () => {
    for (const topic of TOPIC_IDS) {
      for (const troo of [true, false]) {
        // Every story there with the other answer has been met only just now.
        const met = Object.fromEntries(BUILT_IN.claims.filter((s) => s.topic === topic && s.troo !== troo).map((s) => [s.id, { n: 1, ok: 1, last: "2027-02-01" }]));
        for (let n = 1; n < 8; n++) {
          const how = { met, month: 2, rand: seeded(n), today: "2027-02-01" };
          const stops = steered(freeFlight(BUILT_IN, how), BUILT_IN, topic, how);
          const claims = stops.filter((s): s is Claim => s.kind === "claim");
          if (claims.length >= 3) expect(new Set(claims.map((s) => s.troo)).size, `${topic} ${troo} ${n}`).toBe(2);
          expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length);
          expect(steered(stops, BUILT_IN, topic, how)).toEqual(stops);
        }
      }
    }
  });
  it("brings what a corner says is new there, whatever kind it is", () => {
    const month = 4;
    for (const topic of TOPIC_IDS) {
      const own = storiesOf(BUILT_IN).filter((s) => s.topic === topic && inSeason(s, month));
      for (const n of [1, 2, 3, 4, 5]) {
        // All of it met but three, none of which gives another away.
        const rand = seeded(n * 7);
        const fresh: Story[] = [];
        for (const s of shuffled(own.filter((x) => x.kind !== "boss"), rand)) if (fresh.length < 3 && !fresh.some((x) => numberTold(x).some((id) => numberTold(s).includes(id)))) fresh.push(s);
        const met = Object.fromEntries(own.filter((s) => !fresh.includes(s)).map((s) => [s.id, { n: 2, ok: 1, last: "2026-12-30" }]));
        const how = { met, month, rand };
        for (const flights of [9, EGGS_FROM - 1]) {
          const stops = steered(known(freeFlight(BUILT_IN, how), flights), BUILT_IN, topic, how, flights);
          const want = fresh.filter((s) => s.kind !== "eggs" || flights >= EGGS_FROM).filter((s, i, all) => s.kind === "claim" || all.slice(0, i).filter((x) => x.kind === s.kind).length < 2);
          expect(want.filter((s) => !stops.some((x) => x.id === s.id)).map((s) => `${s.kind} ${s.id}`), `${topic} ${n}, ${flights} flights`).toEqual([]);
          expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length);
          soundRoute(kindsOf(stops), `${topic} ${n}`);
        }
      }
    }
  });
  it("counts what's new to you in each corner of the sky, less what the next week's flights bring", () => {
    const day = "2027-01-05";
    const soon = comingUp(BUILT_IN, day);
    const all = untoldOf(BUILT_IN, { met: {}, month: 1 });
    const now = untoldOf(BUILT_IN, { met: {}, month: 1, soon });
    const sum = (n: Untold, when: "now" | "later") => Object.values(n).reduce((a, b) => a + b[when], 0);
    expect(Object.keys(all).sort()).toEqual([...TOPIC_IDS].sort());
    expect(sum(all, "now")).toBe(storiesOf(BUILT_IN).filter((s) => inSeason(s, 1)).length);
    expect(sum(now, "now")).toBeLessThan(sum(all, "now"));
    // What isn't there now is still to come: a corner is all found only once nothing is.
    for (const n of [all, now]) expect(sum(n, "now") + sum(n, "later")).toBe(storiesOf(BUILT_IN).length);
    // There's something new in every corner, for a while.
    for (const t of TOPIC_IDS) expect(now[t].now, t).toBeGreaterThan(3);
    const met = Object.fromEntries(storiesOf(BUILT_IN).filter((s) => s.topic === "space").map((s) => [s.id, { n: 1, ok: 1, last: day }]));
    expect(untoldOf(BUILT_IN, { met, month: 1, soon })).toEqual({ ...now, space: { now: 0, later: 0 } });
  });
  it("fills a Rush with claims you've met, those that fooled you first, and one new one in four", () => {
    const short = storiesOf(BUILT_IN).filter((s): s is Claim => s.kind === "claim" && s.say.length <= 82 && inSeason(s, 4));
    const met: Record<string, Met> = {};
    short.slice(0, 40).forEach((s, i) => (met[s.id] = { n: 1, ok: i % 4 ? 1 : 0, last: `2027-01-${10 + (i % 9)}` }));
    const list = rushClaims(BUILT_IN, { met, month: 4, rand: seeded(3) });
    expect(new Set(list).size).toBe(short.length);
    const fresh = list.slice(0, 40).filter((s) => !met[s.id]).length;
    expect(fresh).toBeGreaterThanOrEqual(9);
    expect(fresh).toBeLessThanOrEqual(11);
    // All ten that fooled you come before the rest you've met.
    const fooled = list.flatMap((s, i) => (met[s.id]?.ok === 0 ? [i] : []));
    expect(fooled).toHaveLength(10);
    expect(Math.max(...fooled)).toBeLessThan(20);
    // With only a few met it's those, one in four new, and then nothing but new ones.
    const three = Object.fromEntries(Object.entries(met).slice(0, 3));
    const few = rushClaims(BUILT_IN, { met: three, month: 4, rand: seeded(3) });
    expect(few.slice(0, 4).filter((s) => three[s.id])).toHaveLength(3);
    expect(few).toHaveLength(short.length);
  });
  it("starts a Rush with what fooled you lately, though a free flight leaves that alone for a week", () => {
    const short = storiesOf(BUILT_IN).filter((s): s is Claim => s.kind === "claim" && s.say.length <= 82 && inSeason(s, 4));
    const today = "2027-04-10";
    const met: Record<string, Met> = Object.fromEntries(short.slice(0, 40).map((s, i) => [s.id, { n: 1, ok: i % 5 ? 1 : 0, last: i % 5 ? "2027-03-20" : "2027-04-07" }]));
    for (let n = 1; n < 6; n++) {
      const how = { met, month: 4, today, rand: seeded(n) };
      const first = rushClaims(BUILT_IN, { ...how, day: today }).slice(0, 12);
      expect(first.filter((s) => met[s.id]?.ok === 0), String(n)).toHaveLength(8);
      expect(freeFlight(BUILT_IN, how).filter((s) => met[s.id]?.ok === 0), String(n)).toEqual([]);
    }
  });
  it("has nothing in a second Rush that you had today already, while there's anything else", () => {
    const short = storiesOf(BUILT_IN).filter((s): s is Claim => s.kind === "claim" && s.say.length <= 82 && inSeason(s, 4));
    const day = "2027-04-10";
    const had = (from: number, to: number, last: string): Record<string, Met> => Object.fromEntries(short.slice(from, to).map((s) => [s.id, { n: 1, ok: 1, last }]));
    // Everything you've met, you've met today: they're all new, until there's nothing new left.
    const today = had(0, 24, day);
    const second = rushClaims(BUILT_IN, { met: today, month: 4, day, rand: seeded(7) });
    expect(second.findIndex((s) => today[s.id])).toBe(second.length - 24);
    // With some from days before, those come first, as in any Rush.
    const both = { ...today, ...had(24, 40, "2027-03-20") };
    const first = rushClaims(BUILT_IN, { met: both, month: 4, day, rand: seeded(7) }).slice(0, 16);
    expect(first.filter((s) => both[s.id]?.last === day)).toHaveLength(0);
    expect(first.filter((s) => both[s.id])).toHaveLength(12);
  });
  it("has nothing in a Rush that you heard only days ago, while there's anything new", () => {
    const short = storiesOf(BUILT_IN).filter((s): s is Claim => s.kind === "claim" && s.say.length <= 82 && inSeason(s, 4));
    const day = "2027-04-10";
    const had = (from: number, to: number, last: string, ok = 1): Record<string, Met> => Object.fromEntries(short.slice(from, to).map((s) => [s.id, { n: 1, ok, last }]));
    const list = (met: Record<string, Met>) => rushClaims(BUILT_IN, { met, month: 4, day, rand: seeded(7) });
    const rush = (met: Record<string, Met>) => list(met).slice(0, 16).filter((s) => met[s.id]).length;
    // What you got right is due again after five days, and what fooled you after three: then it's three in four.
    expect([9, 8, 7, 6, 5, 4].map((on) => rush(had(0, 30, `2027-04-0${on}`)))).toEqual([0, 0, 0, 0, 12, 12]);
    expect([9, 8, 7].map((on) => rush(had(0, 30, `2027-04-0${on}`, 0)))).toEqual([0, 0, 12]);
    // With only a few due it's those, and then nothing but new ones.
    expect(rush({ ...had(0, 6, "2027-04-01"), ...had(6, 30, "2027-04-09") })).toBe(6);
    // With nothing new left either, it's what you heard longest ago, and today's last of all.
    const none = list({ ...had(0, 40, "2027-04-09"), ...had(40, 80, "2027-04-07"), ...had(80, short.length, day) });
    const last = (s: Claim) => (short.indexOf(short.find((x) => x.id === s.id)!) < 40 ? 9 : short.indexOf(short.find((x) => x.id === s.id)!) < 80 ? 7 : 10);
    expect(new Set(none.slice(0, 30).map(last))).toEqual(new Set([7]));
    expect(new Set(none.slice(-30).map(last))).toEqual(new Set([10]));
  });
  it("starts somebody's first Rush with easy ones, and none that's on the next three weeks' flights", () => {
    const day = "2027-01-04";
    const soon = comingUp(BUILT_IN, day, {});
    for (let n = 1; n < 8; n++) {
      const first = rushClaims(BUILT_IN, { met: {}, month: 1, day, today: day, soon, rand: seeded(n) });
      expect(first.slice(0, 3).map((s) => s.level), String(n)).toEqual([1, 1, 1]);
      expect(first.slice(0, 30).filter((s) => soon.has(s.id)).map((s) => s.id), String(n)).toEqual([]);
    }
  });
  it("tells the one the time ran out on, and doesn't start the next Rush with it", () => {
    const day = "2027-01-04";
    const find = (id: string) => storyOf(BUILT_IN, id);
    const how = { met: {}, month: 1, day, rand: seeded(5) };
    const [a, b] = rushClaims(BUILT_IN, how);
    const run = rushLate(rushAnswer(startRush(), a!, a!.troo).run, b!);
    const p = afterRush(EMPTY, run, find, day);
    // Heard, neither right nor wrong, with the joke it was told with; and it's no answer.
    expect(p.met[b!.id]).toEqual({ n: 0, ok: 0, last: day, jokes: { own: day } });
    expect([p.best.rushRight, p.points]).toEqual([1, RUSH.point]);
    expect(rushClaims(BUILT_IN, { ...how, met: p.met }).slice(0, 60).some((s) => s.id === b!.id)).toBe(false);
    // One of a Pop the Lie's counts for the next one's turn, and leaves its stop as it was.
    const t = BUILT_IN.trios[0]!;
    const met = { [t.id]: { n: 1, ok: 1, last: "2026-12-28", jokes: { own: "2026-12-28" } } };
    const card = asSaid(t, t.says.findIndex((s) => s.lie))!;
    expect(afterRush({ ...EMPTY, met }, rushLate(startRush(), card), find, day).met[t.id]).toEqual({ ...met[t.id], said: { n: 1, last: day }, jokes: { own: "2026-12-28", back: day } });
  });
  it("tells a story its third time in a Rush with the joke you haven't heard, whichever way around you first met it", () => {
    const day = "2027-04-10";
    const ones = BUILT_IN.claims.filter((s) => s.flip?.punch && s.say.length <= 82 && inSeason(s, 4));
    for (const way of [(s: Claim) => s, flipped]) {
      const heard: Record<string, string[]> = {};
      let p = EMPTY;
      for (const s of ones.map(way)) {
        heard[s.id] = [s.punch, toldAgain(s).punch];
        p = afterStop(afterStop(p, s, true, "2027-03-01"), toldAgain(s), true, "2027-03-08");
      }
      const third = rushClaims(BUILT_IN, { met: p.met, month: 4, day, rand: seeded(7) }).filter((s) => heard[s.id]);
      expect(third).toHaveLength(ones.length);
      expect(third.filter((s) => heard[s.id]!.includes(s.punch)).map((s) => s.id)).toEqual([]);
    }
  });
  it("tells no joke in a Rush that you've heard in the last two weeks, while there are others", () => {
    const short = storiesOf(BUILT_IN).filter((s): s is Claim => s.kind === "claim" && s.say.length <= 82 && inSeason(s, 4));
    const day = "2027-04-10";
    // One, two or all three of its jokes heard, and a week ago; and the last of them long ago.
    const [ago, before] = ["2027-04-02", "2027-02-01"];
    const met: Record<string, Met> = Object.fromEntries(short.slice(0, 60).map((s, i) => [s.id, { n: 1 + (i % 3), ok: 1, last: i < 45 ? ago : before, jokes: { own: i < 45 ? ago : before, ...(i % 3 ? { back: i < 45 ? ago : before } : {}), ...(i % 3 === 2 && s.flip!.punch ? { turned: ago } : {}) } }]));
    const list = rushClaims(BUILT_IN, { met, month: 4, day, rand: seeded(7) }).slice(0, 24);
    for (const s of list) {
      const m = met[s.id];
      if (!m) continue;
      // The second time it's the other punch line, and the third its other telling's, where it has one.
      const joke = jokeOf(s)!;
      expect(m.jokes![joke] ?? "", s.id).not.toBe(ago);
      if (!m.jokes!.back) expect(joke, s.id).toBe("back");
      if (joke === "turned") expect(Boolean(s.flipped), s.id).toBe(true);
    }
    // (Give or take the few that are moved so there's no long run of one answer.)
    expect(list.filter((s) => met[s.id]).length).toBeGreaterThan(16);
  });
  it("tells about half of a Rush's stories you've met the other way around, and never one that's new to you", () => {
    const met: Record<string, Met> = Object.fromEntries(BUILT_IN.claims.slice(0, 80).map((s) => [s.id, { n: 1, ok: 1, last: "2027-01-10" }]));
    const list = rushClaims(BUILT_IN, { met, month: 4, rand: seeded(5) });
    const turned = list.filter((s) => s.flipped);
    expect(turned.every((s) => met[s.id])).toBe(true);
    expect(turned.length).toBeGreaterThan(24);
    expect(turned.length).toBeLessThan(56);
    // Each story once, whichever way it's told, and still never four of the same answer in a row.
    expect(new Set(list.map((s) => s.id)).size).toBe(list.length);
    expect(list.slice(0, 80).some((_s, i, all) => i >= 3 && [1, 2, 3].every((k) => all[i - k]!.troo === all[i]!.troo))).toBe(false);
    expect(rushClaims(BUILT_IN, { met: {}, month: 4, rand: seeded(5) }).some((s) => s.flipped)).toBe(false);
  });
  it("tells the days' Troo or Lies the other way around every other time they come up, the same for everyone", () => {
    const always = BUILT_IN.claims.filter((s) => !s.months && !s.fib).length;
    // How many claims the days before a day had, and so which time through it is.
    const time = (day: string) => Math.floor(stopsBefore(flightNumber(day) - 1, "claim") / always);
    const seen = { 0: 0, 1: 0 };
    let day = FIRST_DAY;
    for (let i = 0; i < 130; i++, day = dayAfter(day)) {
      const claims = dailyFlight(BUILT_IN, day).filter((s): s is Claim => s.kind === "claim");
      const next = time(dayAfter(day));
      if (time(day) !== next || time(day) > 1) continue;
      const of = time(day) as 0 | 1;
      seen[of]++;
      // The season's own are told as they are, and so is one put in so that they aren't all the same answer.
      const own = claims.filter((s) => !s.months);
      expect(own.filter((s) => Boolean(s.flipped) !== Boolean(of)).length, day).toBeLessThanOrEqual(of);
      expect(new Set(claims.map((s) => s.id)).size, day).toBe(claims.length);
      if (claims.length > 2) expect(new Set(claims.map((s) => s.troo)).size, day).toBe(2);
    }
    expect(seen[0]).toBeGreaterThan(40);
    expect(seen[1]).toBeGreaterThan(40);
  });
  it("tells some of a free flight's stories you've met the other way around, a rematch too, but one you're after as it was", () => {
    const met: Record<string, Met> = Object.fromEntries(BUILT_IN.claims.map((s, i) => [s.id, { n: 1, ok: i === 7 ? 0 : 1, last: "2027-01-10" }]));
    const hidden = BUILT_IN.claims[30]!;
    let turned = 0;
    let rematches = 0;
    for (let i = 0; i < 40; i++) {
      const claims = freeFlight(BUILT_IN, { met, month: 4, rand: seeded(i + 1), day: "2027-04-02", hidden }).filter((s): s is Claim => s.kind === "claim");
      expect(claims[0]!.id).toBe(BUILT_IN.claims[7]!.id);
      if (claims[0]!.flipped) rematches++;
      expect(claims).toContain(hidden);
      expect(new Set(claims.map((s) => s.id)).size).toBe(claims.length);
      turned += claims.filter((s) => s.flipped).length;
    }
    expect(turned).toBeGreaterThan(4);
    expect(rematches).toBeGreaterThan(8);
    expect(rematches).toBeLessThan(32);
  });
  it("lines up a Rush with never more than three of the same answer in a row", () => {
    const list = rushClaims(deck, { met: {}, month: 1, rand: seeded(9) });
    expect(list.length).toBe(26 + 12);
    expect(list.slice(0, 3).every((s) => s.level === 1)).toBe(true);
    const same = many(6, (i) => withKinds({ claims: [claim(i * 2)], trios: [], warps: [], bosses: [] }).claims[0]!);
    const other = withKinds({ claims: [claim(1), claim(3)], trios: [], warps: [], bosses: [] }).claims;
    const out = unstreaked([...same, ...other]);
    expect(out).toHaveLength(8);
    expect(out.slice(0, 4).map((s) => s.troo)).toEqual([true, true, true, false]);
  });
  it("shuffles the same way for the same seed", () => {
    expect(shuffled([1, 2, 3, 4, 5], seeded(3))).toEqual(shuffled([1, 2, 3, 4, 5], seeded(3)));
    expect(seedOf("a")).not.toBe(seedOf("b"));
    expect(storyOf(deck, "t3")?.kind).toBe("trio");
    expect(storyOf(deck, "nope")).toBeNull();
    expect(storiesOf(deck)).toHaveLength(29 + 12 + 20 + 12 + 12 + 12);
  });
});

describe("Troolies' rules", () => {
  const run = () => startRun("daily", "2027-01-05", dailyFlight(deck, "2027-01-05"));
  it("multiplies a streak, up to ×5", () => {
    expect([0, 1, 2, 3, 4, 6, 8, 20].map((n) => multiplier(n))).toEqual([1, 1, 2, 2, 3, 4, 5, 5]);
  });
  it("puts a sphere out for a miss, the last one first, and lights one again after three in a row", () => {
    let o = answer(run(), false, 0);
    expect(o).toMatchObject({ lost: 2, points: 0, relit: null });
    o = answer(o.run, false, 0);
    expect(o.run.lit).toEqual([true, false, false]);
    o = answer(o.run, true, 100);
    o = answer(o.run, true, 100);
    expect(o).toMatchObject({ points: 200, times: 2, relit: null });
    o = answer(o.run, true, 100);
    expect(o.relit).toBe(1);
    expect(o.run.lit).toEqual([true, true, false]);
    // The next one takes three more.
    o = answer(o.run, true, 100);
    expect(o.relit).toBeNull();
    o = answer(answer(o.run, true, 100).run, true, 100);
    expect(o.relit).toBe(2);
    expect(spheresLit(o.run)).toBe(3);
    // With all three lit, nothing to light, and the charge waits.
    o = answer(answer(answer(o.run, true, 1).run, true, 1).run, true, 1);
    expect(o.relit).toBeNull();
    expect(answer(o.run, false, 0).run.charge).toBe(0);
  });
  it("lets a light hold after a miss by next to nothing, though the streak is over", () => {
    const two = answer(answer(run(), true, 100).run, true, 100).run;
    expect(answer(two, false, 300, true)).toMatchObject({ points: 0, lost: null, held: 2, run: { lit: [true, true, true], streak: 0, charge: 0, score: two.score } });
    // Not one that's out already, and nothing flickers for a plain miss or a hit.
    const dark = { ...two, lit: [false, false, false] as [boolean, boolean, boolean] };
    expect(answer(dark, false, 300, true)).toMatchObject({ lost: null, held: null, run: { lit: [false, false, false] } });
    expect(answer({ ...two, lit: [true, false, false] }, false, 300, true).held).toBe(0);
    expect(answer(two, false, 300)).toMatchObject({ lost: 2, held: null });
    expect(answer(two, true, 300).held).toBeNull();
  });
  it("never ends early, however many are missed", () => {
    let r = run();
    for (const _ of r.stops) r = stopDone(answer(r, false, 0).run, { ok: false, points: 0 });
    expect(landed(r)).toBe(true);
    expect(finalScore(r)).toBe(0);
    expect(r.marks).toHaveLength(8);
    expect(stopDone(r, { ok: true, points: 5 })).toBe(r);
  });
  it("adds five hundred for each sphere still lit", () => {
    let r = run();
    r = answer(r, true, 100).run;
    expect(finalScore(r)).toBe(100 + 3 * SCORE.sphere);
  });
  it("is past a stop, as it's kept, the moment that stop is answered", () => {
    let r = run();
    const o = answer(r, false, 0);
    const next = afterAnswer(o.run, false, o.points);
    expect(next).toMatchObject({ at: 1, lit: [true, true, false], marks: [{ id: r.stops[0]!.id, kind: r.stops[0]!.kind, ok: false, points: 0 }] });
    const warp = r.stops.findIndex((s) => s.kind === "warp");
    r = { ...r, at: warp };
    expect(afterAnswer(answer(r, true, 300).run, true, 300, -2).marks[0]).toEqual({ id: r.stops[warp]!.id, kind: "warp", ok: true, points: 300, off: -2 });
  });
  it("keeps The Big One where it is until its third question, and then with all it earned", () => {
    const start: Run = { ...run(), at: 7 };
    const play = (...said: boolean[]) =>
      said.reduce<{ shown: Run; kept: Run }>(({ shown }, ok) => {
        const o = answer(shown, ok, ok ? bossPays(shown.part ?? { asked: 0, hits: 0 }) : 0);
        return { shown: o.run, kept: afterAnswer(o.run, ok, o.points) };
      }, { shown: start, kept: start });
    expect(play(true).kept).toMatchObject({ at: 7, marks: [], part: { asked: 1, hits: 1, points: 150 } });
    expect(play(true, false).kept).toMatchObject({ at: 7, part: { asked: 2, hits: 1, points: 150 } });
    const two = play(true, false, true).kept;
    expect(landed(two)).toBe(true);
    // The last one right, and the bomb goes off: what it adds is in what's kept, before the blast that shows it.
    expect(two).toMatchObject({ part: null, score: 300 + SCORE.bomb, marks: [{ kind: "boss", ok: true, hits: 2, points: 300 + SCORE.bomb }] });
    const all = play(true, true, true);
    expect(all.kept.score).toBe(all.shown.score + SCORE.bombAll);
    expect(all.kept.marks[0]).toMatchObject({ ok: true, hits: 3, points: 150 + 300 + SCORE.bombAll });
    // The last one decides, whatever came before it.
    expect(play(false, false, true).kept.marks[0]).toMatchObject({ ok: true, hits: 1, points: 150 + SCORE.bomb });
    expect(all.kept.marks[0]).not.toHaveProperty("early");
    expect(play(true, true, false).kept.marks[0]).toMatchObject({ ok: false, hits: 2, points: 450 });
    expect(play(false, true, false).kept.marks[0]).toMatchObject({ ok: false, hits: 1 });
  });
  it("arms the truth bomb with two right: thrown at once it's a sure thing, and one more question is a gamble", () => {
    const start: Run = { ...run(), at: 7 };
    const one = answer(start, true, SCORE.boss).run;
    const two = answer(one, true, SCORE.boss).run;
    expect([start, one, two, answer(one, false, 0).run, answer(two, true, SCORE.boss).run].map(armed)).toEqual([false, false, true, false, false]);
    const now = blown(two);
    expect(now.marks[0]).toMatchObject({ kind: "boss", ok: true, hits: 2, early: true, points: 450 + SCORE.bombNow });
    expect(landed(now)).toBe(true);
    // Good enough to solve it, and not a perfect flight.
    expect(perfect(now)).toBe(false);
    // Double or nothing. Two in three sure of the last one, going on pays; torn between two of them, the sure thing does (a miss puts out a light, too, which is worth something at the end).
    expect(SCORE.bombAll).toBe(2 * SCORE.bombNow);
    const going = (p: number) => p * SCORE.bombAll - (1 - p) * SCORE.sphere;
    expect(going(0.5)).toBeLessThan(SCORE.bombNow * 0.6);
    expect(going(0.67)).toBeGreaterThan(SCORE.bombNow);
    // And that's all there is to it, whatever the streak: once it's armed, the last question pays nothing of its own.
    expect([bossPays({ asked: 0, hits: 0 }), bossPays({ asked: 1, hits: 1 }), bossPays({ asked: 2, hits: 1 }), bossPays({ asked: 2, hits: 2 })]).toEqual([SCORE.boss, SCORE.boss, SCORE.boss, 0]);
    expect([start, one, two, answer(one, false, 0).run, answer(two, true, 0).run, answer(two, false, 0).run].map(onTheBomb)).toEqual([false, false, true, false, true, false]);
    // A miss behind you, the bomb pays less: it was never offered.
    expect([bombPays({ asked: 2, hits: 2 }), bombPays({ asked: 3, hits: 3 }), bombPays({ asked: 3, hits: 2 })]).toEqual([SCORE.bombNow, SCORE.bombAll, SCORE.bomb]);
  });
  it("lights a sphere again as The Big One goes, so nobody who cracks it crashes", () => {
    const dark: Run = { ...run(), at: 7, lit: [false, false, false], part: { asked: 3, hits: 1, points: 150 } };
    expect(boom(dark)).toMatchObject({ points: SCORE.bomb, relit: 0 });
    expect(boom(dark).run).toMatchObject({ lit: [true, false, false], score: SCORE.bomb });
    expect(boom({ ...dark, lit: [true, true, true] }).relit).toBeNull();
    expect(spheresLit(blown(dark))).toBe(1);
  });
  it("has one gold star a flight, to bet on a Troo or Lie: a flat bonus when it's right, gone when it's wrong", () => {
    const stops = freeFlight(deck, { met: {}, month: 1, rand: seeded(5) });
    const claims = stops.flatMap((x, i) => (x.kind === "claim" ? [i] : []));
    let r = startRun("free", FIRST_DAY, stops);
    expect(canStar(r)).toBe(true);
    // It can be taken back until the answer is given.
    expect(withStar(withStar(r, true), false)).toMatchObject({ stars: 1, starred: [] });
    const bet = withStar(r, true);
    expect(bet).toMatchObject({ stars: 0, starred: [0] });
    expect(canStar(bet)).toBe(false);
    // The same bonus whatever the streak: it's for the answer you're surest of, not the one that pays most.
    expect(answer(bet, true, 130)).toMatchObject({ gold: true, points: 130 + SCORE.star[0], times: 1 });
    expect(answer({ ...bet, streak: 3 }, true, 130)).toMatchObject({ gold: true, points: 390 + SCORE.star[0], times: 3 });
    // It grows with every Troo or Lie it's held past, and not with anything else.
    expect(stops.map((_s, i) => starWorth({ ...r, at: i }))).toEqual(stops.map((_s, i) => SCORE.star[Math.min(2, claims.filter((c) => c < i).length)]));
    expect(claims.map((at) => starWorth({ ...r, at }))).toEqual([...SCORE.star]);
    expect(claims.map((at) => starWas({ ...r, at }))).toEqual([SCORE.star[0], ...SCORE.star.slice(0, 2)]);
    expect(answer(withStar({ ...r, at: claims[2]! }, true), true, 130).points).toBe(130 + SCORE.star[2]);
    // It's worth a little more for waiting, and never so much that waiting is always right: nine in ten sure of this one beats three in four sure of the last.
    expect(0.9 * SCORE.star[0]).toBeGreaterThanOrEqual(0.75 * SCORE.star[2]);
    expect(answer(bet, false, 130)).toMatchObject({ gold: true, points: 0 });
    const lost = afterAnswer(answer(bet, false, 0).run, false, 0);
    expect(lost.marks[0]).toMatchObject({ ok: false, gold: true });
    expect(canStar({ ...lost, at: claims[1]! })).toBe(false);
    expect(withStar(lost, false)).toMatchObject({ stars: 0, starred: [0] });
    expect(gridOf([{ ...lost.marks[0]!, ok: true }, lost.marks[0]!])).toBe("🟡⚫");
    // Not on the other kinds of stop, and it says when it's now or never.
    while (r.at < stops.length) {
      expect(canStar(r)).toBe(claims.includes(r.at));
      expect(lastStar(r)).toBe(r.at >= claims.at(-1)! ? "Last chance to use your star" : null);
      r = stopDone(answer(r, true, 0).run, { ok: true, points: 0 });
    }
    expect(r.marks.some((m) => m.gold)).toBe(false);
  });
  it("counts how many stories in a row were right, The Big One as one", () => {
    const m = (ok: boolean) => ({ ok });
    expect(inARow([])).toBe(0);
    expect(inARow([m(true), m(true), m(false), m(true), m(true), m(true)])).toBe(3);
  });
  it("is perfect only when nothing at all got past, not even one question of The Big One", () => {
    const right = many(7, (i) => ({ id: `s${i}`, kind: "claim" as const, ok: true, points: 1 }));
    const boss = (hits: number) => ({ id: "b", kind: "boss" as const, ok: hits > 1, points: 1, hits });
    expect(perfect({ marks: [...right, boss(3)] })).toBe(true);
    expect(perfect({ marks: [...right, boss(2)] })).toBe(false);
    expect(perfect({ marks: [{ ...right[0]!, ok: false }, boss(3)] })).toBe(false);
  });
  it("scores Time Warp by how near the guess is", () => {
    expect(warpPoints(0, 60)).toBe(SCORE.warpExact);
    expect(warpPoints(1, 60)).toBeGreaterThan(warpPoints(-5, 60));
    expect(warpPoints(5, 60)).toBe(warpPoints(-5, 60));
    expect(warpPoints(40, 60)).toBe(0);
    expect(warpClose(2, 16)).toBe(true);
    expect(warpClose(3, 16)).toBe(false);
    expect(warpClose(6, 100)).toBe(true);
    expect(warpReach(16)).toBe(2);
    expect(warpReach(100)).toBe(6);
    // Just outside is "so close"; a hit isn't, and neither is anything farther off.
    expect([6, 7, 8, 9].map((off) => warpAlmost(off, 100))).toEqual([false, true, true, false]);
    expect([2, 3, 4].map((off) => warpAlmost(-off, 16))).toEqual([false, true, false]);
  });
  it("ends a Rush after three misses, and keeps what was missed", () => {
    let r = startRush();
    const yes = { id: "a", troo: true };
    for (let i = 0; i < 3; i++) r = rushAnswer(r, yes, true).run;
    expect(r.score).toBe(RUSH.point * (1 + 1 + 2));
    expect(rushAnswer(r, yes, false)).toMatchObject({ ok: false, points: 0 });
    for (let i = 0; i < 3; i++) {
      expect(rushOver(r)).toBe(false);
      r = rushAnswer(r, { id: `m${i}`, troo: false }, true).run;
    }
    expect(rushOver(r)).toBe(true);
    expect(r.missed).toEqual(["m0", "m1", "m2"]);
    // One that came back flipped is shown again as it was told, and counts for its story.
    const back = flipped(BUILT_IN.claims.find((s) => s.troo && !s.flip?.trick)!);
    const { run } = rushAnswer(startRush(), back, !back.troo);
    expect(toldAs(run.missed[0]!, (id) => storyOf(BUILT_IN, id))).toEqual(back);
    const lie = BUILT_IN.claims.find((s) => !s.troo)!;
    const kept = afterRush(EMPTY, rushAnswer(run, flipped(lie), true).run, (id) => storyOf(BUILT_IN, id), "2027-01-05");
    expect(kept.met).toMatchObject({ [back.id]: { n: 1, ok: 0 }, [lie.id]: { n: 1, ok: 1 } });
    // (Nobody saw through a trick, or fell for one, that wasn't there.)
    expect(kept.tricks).toEqual({});
    expect(r.longest).toBe(3);
    expect(canRush(deck)).toBe(true);
    expect(canRush({ ...deck, claims: [] })).toBe(false);
  });

  it("says once that you're past your best, and never the first time", () => {
    expect(passes(300, 300, 400)).toBe(true);
    expect(passes(300, 200, 300)).toBe(false); // Level with it isn't past it.
    expect(passes(300, 400, 550)).toBe(false); // Past it already.
    expect(passes(0, 0, 50)).toBe(false);
  });
  it("holds a Rush's joke a moment, longer when you missed it, and ends on the wildest ones", () => {
    expect(jokeMs(20, true)).toBeLessThan(1600);
    // Long enough to read (a touch goes on at once), and always longer for one that got past you.
    expect(jokeMs(47, true)).toBeLessThan(2500);
    expect(jokeMs(47, false)).toBeGreaterThan(jokeMs(47, true) + 400);
    const level = (id: string, level: 1 | 2 | 3, troo: boolean) => ({ ...withKinds({ claims: [claim(0, { id, level, troo })], trios: [], warps: [], bosses: [] }).claims[0]! });
    const all = [level("easy", 1, true), level("lie", 3, false), level("troo", 3, true), level("mid", 2, true)];
    expect(wildest(all).map((c) => c.id)).toEqual(["troo", "lie", "mid"]);
    expect(wildest(all, 1)).toHaveLength(1);
    expect(all[0]!.id).toBe("easy");
  });
});

describe("what Troolies keeps", () => {
  const landedRun = (day: string, mode: "daily" | "free" = "daily"): Run => {
    let r = startRun(mode, day, dailyFlight(deck, day));
    while (!landed(r)) {
      const kind = r.stops[r.at]!.kind;
      const o = answer(r, true, 100);
      r = stopDone(o.run, { ok: true, points: o.points, ...(kind === "boss" ? { hits: 3 } : {}), ...(kind === "warp" || kind === "guess" ? { off: 0 } : {}) });
    }
    return r;
  };
  it("counts days in a row, once a day", () => {
    let p = afterFlight(EMPTY, landedRun("2027-01-05"), "2027-01-05");
    expect(p.streak).toEqual({ n: 1, last: "2027-01-05", best: 1 });
    const first = p.days["2027-01-05"]!;
    expect(first.grid).toBe("💥🟢🔧🎯🟢🎯🟢🌟");
    p = afterFlight(p, landedRun("2027-01-05"), "2027-01-05");
    expect(p.streak.n).toBe(1);
    expect(p.days["2027-01-05"]).toEqual(first);
    p = afterFlight(p, landedRun("2027-01-06"), "2027-01-06");
    expect(p.streak.n).toBe(2);
    expect(streakNow(p, "2027-01-06")).toBe(2);
    expect(streakNow(p, "2027-01-07")).toBe(2);
    expect(streakNow(p, "2027-01-08")).toBe(0);
    p = afterFlight(p, landedRun("2027-01-09"), "2027-01-09");
    expect(p.streak).toEqual({ n: 1, last: "2027-01-09", best: 2 });
    // Home from Tokyo it's the 8th again, which hadn't been flown: two in a row, and the 10th makes three.
    p = afterFlight(p, landedRun("2027-01-08"), "2027-01-08");
    expect(p.streak).toEqual({ n: 2, last: "2027-01-09", best: 2 });
    p = afterFlight(p, landedRun("2027-01-10"), "2027-01-10");
    expect(p.streak).toEqual({ n: 3, last: "2027-01-10", best: 3 });
    // An iPhone whose clock had been years ahead starts again from the day it really is.
    p = afterFlight({ ...p, streak: { n: 9, last: "2030-05-01", best: 9 } }, landedRun("2027-01-11"), "2027-01-11");
    expect(p.streak).toEqual({ n: 1, last: "2027-01-11", best: 9 });
    // A free flight earns points but isn't the day's.
    const free = afterFlight(EMPTY, landedRun("2027-01-05", "free"), "2027-01-05");
    expect(free.days).toEqual({});
    expect(free.streak.n).toBe(0);
    expect(free.points).toBeGreaterThan(0);
  });
  it("keeps every story met, and which tricks get through", () => {
    const lie = deck.claims.find((s) => s.trick)!;
    let p = afterStop(EMPTY, lie, false, "2027-01-05");
    p = afterStop(p, lie, false, "2027-01-06");
    p = afterStop(p, lie, true, "2027-01-07");
    expect(p.met[lie.id]).toMatchObject({ n: 3, ok: 1, last: "2027-01-07" });
    expect(p.tricks.madeup).toEqual([1, 2]);
    const troo = deck.claims.find((s) => s.troo)!;
    expect(afterStop(EMPTY, troo, true, "2027-01-05").tricks).toEqual({});
  });
  it("remembers the day a story was last right, when it's been wrong since", () => {
    // (A Big One cracked is the planet of that day in My Sky, whatever comes of betting on it again.)
    const one = deck.bosses[0]!;
    const won = afterStop(EMPTY, one, true, "2027-01-05");
    expect(won.met[one.id]).toEqual({ n: 1, ok: 1, last: "2027-01-05" });
    const lost = afterStop(afterStop(won, one, false, "2027-02-03"), one, false, "2027-02-27");
    expect(lost.met[one.id]).toEqual({ n: 3, ok: 1, last: "2027-02-27", won: "2027-01-05" });
    expect(readProgress(JSON.stringify(lost)).met).toEqual(lost.met);
    expect(afterStop(lost, one, true, "2027-03-23").met[one.id]).toEqual({ n: 4, ok: 2, last: "2027-03-23" });
    expect(afterStop(EMPTY, one, false, "2027-01-05").met[one.id]).toEqual({ n: 1, ok: 0, last: "2027-01-05" });
    expect(readProgress('{"met":{"a":{"n":2,"ok":1,"last":"2027-01-05","won":"soon"}}}').met).toEqual({ a: { n: 2, ok: 1, last: "2027-01-05" } });
  });
  it("adds a Rush to it", () => {
    let r = startRush();
    r = rushAnswer(r, deck.claims[1]!, true).run;
    r = rushAnswer(r, deck.claims[2]!, true).run;
    const p = afterRush(EMPTY, r, (id) => storyOf(deck, id), "2027-01-05");
    expect(Object.keys(p.met)).toHaveLength(2);
    expect(p.best).toMatchObject({ rush: 50, rushRight: 1 });
    // How it's played isn't told again.
    expect(p.hints.rush).toBe(true);
    expect(p.points).toBe(50);
  });
  it("reads back what it kept, and shrugs off anything broken", () => {
    const p = afterFlight(afterStop(EMPTY, deck.claims[1]!, false, "2027-01-05"), landedRun("2027-01-05"), "2027-01-05");
    expect(readProgress(JSON.stringify(p))).toEqual(p);
    expect(readProgress(null)).toBe(EMPTY);
    expect(readProgress("{oops")).toBe(EMPTY);
    expect(readProgress("7")).toBe(EMPTY);
    expect(readProgress('{"met":{"a":{"n":-3,"ok":9,"last":5}},"days":{"x":{}},"streak":{"n":"no"},"tricks":{"old":[2]}}')).toMatchObject({
      met: { a: { n: 0, ok: 0, last: "2026-12-24" } },
      days: {},
      streak: { n: 0, last: null, best: 0 },
      tricks: { old: [2, 0] },
    });
  });
  it("keeps a flight left partway, and picks it up where it was", () => {
    let r = startRun("daily", "2027-01-05", dailyFlight(deck, "2027-01-05"));
    const find = (id: string) => storyOf(deck, id);
    expect(withOpen(EMPTY, r).open).toEqual({});
    for (let i = 0; i < 3; i++) {
      const o = answer(r, i !== 1, 100);
      r = stopDone(o.run, { ok: i !== 1, points: o.points });
    }
    const p = readProgress(JSON.stringify(withOpen(EMPTY, r)));
    expect(resumed(p, "daily", "2027-01-05", find)).toEqual(r);
    // Not on another day, not when one of its stories has gone, and not once it has landed.
    expect(resumed(p, "daily", "2027-01-06", find)).toBeNull();
    expect(resumed(p, "daily", "2027-01-05", (id) => (id === r.stops[5]!.id ? null : find(id)))).toBeNull();
    while (!landed(r)) r = stopDone(answer(r, true, 1).run, { ok: true, points: 1 });
    expect(resumed(withOpen(p, r), "daily", "2027-01-05", find)).toBeNull();
    // Its landing can be looked at again that day.
    const after = readProgress(JSON.stringify(afterFlight(withOpen(p, r), r, r.day)));
    expect(after.open).toEqual({});
    expect(landedOn(after, "2027-01-05", find)).toEqual(r);
    expect(landedOn(after, "2027-01-06", find)).toBeNull();
    expect(readProgress('{"open":{"daily":{"day":"2027-01-05","ids":["a"],"at":4,"lit":[1,1,1],"marks":[]},"free":7}}').open).toEqual({});
    // A free flight can wait until another day.
    const free = withOpen(EMPTY, { ...startRun("free", "2027-01-05", dailyFlight(deck, "2027-01-05")), at: 1, marks: [{ id: "x", kind: "claim", ok: true, points: 1 }] });
    // Where a flight was off to is said once as it sets off: picked up again, it isn't.
    const setOff = withOpen(EMPTY, { ...startRun("free", "2027-01-05", dailyFlight(deck, "2027-01-05")), at: 1, topic: "space" });
    expect(setOff.open.free).toBeDefined();
    expect(Object.keys(setOff.open.free!)).not.toEqual(expect.arrayContaining(["topic"]));
    expect(resumed(free, "free", "2027-01-09", find)?.at).toBe(1);
  });
  it("keeps what can't be undone at the very first stop: Oo asked, or a dial locked in", () => {
    const find = (id: string) => storyOf(deck, id);
    const stops = dailyFlight(deck, "2027-01-05");
    const r = startRun("daily", "2027-01-05", stops, null, [{ at: 0, bluff: false }]);
    const back = (run: Run) => resumed(readProgress(JSON.stringify(withOpen(EMPTY, run))), "daily", "2027-01-05", find);
    expect(back(r)).toBeNull();
    expect(back(ask(r))).toEqual(ask(r));
    expect(back(ask(r))).toMatchObject({ at: 0, asks: 0, asked: [0] });
    const locked = lockIn(lockIn(r, 40), 900);
    expect(back(locked)).toEqual(locked);
    // Once the stop is done, the next has its own.
    expect(stopDone(locked, { ok: false, points: 0 }).locked).toEqual([]);
    // What makes no sense is left out, and then there may be nothing to come back to.
    const odd = (o: object) => readProgress(JSON.stringify({ open: { daily: { ...withOpen(EMPTY, locked).open.daily, ...o } } })).open.daily;
    expect(odd({ locked: ["x", -3, 40, null] })?.locked).toEqual([40]);
    expect(odd({ locked: "x" })).toBeUndefined();
    expect(odd({ at: 0.5 })).toBeUndefined();
  });
  it("picks The Big One up at the question it was left at", () => {
    const find = (id: string) => storyOf(deck, id);
    let r = startRun("daily", "2027-01-05", dailyFlight(deck, "2027-01-05"));
    while (r.at < 7) r = stopDone(answer(r, true, 1).run, { ok: true, points: 1 });
    const o = answer(r, true, SCORE.boss);
    const kept = readProgress(JSON.stringify(withOpen(EMPTY, afterAnswer(o.run, true, o.points))));
    expect(resumed(kept, "daily", "2027-01-05", find)).toMatchObject({ at: 7, part: { asked: 1, hits: 1, points: o.points } });
    // One that makes no sense is left out: it starts over with its first question.
    for (const part of [{ asked: 3, hits: 3, points: 9 }, { asked: 0, hits: 0, points: 0 }, "x", { asked: 1.5 }]) {
      const odd = readProgress(JSON.stringify({ ...kept, open: { daily: { ...kept.open.daily, part } } }));
      expect(odd.open.daily).toMatchObject({ at: 7, part: null });
    }
  });
  it("lands a flight that was left with everything answered, once", () => {
    const find = (id: string) => storyOf(deck, id);
    const r = landedRun("2027-01-05");
    const left = readProgress(JSON.stringify(withOpen(EMPTY, r)));
    expect(left.open.daily?.at).toBe(8);
    // Also the day after: it was flown on its own day.
    const p = landLeft(left, find, "2027-01-06");
    expect(p).toEqual(afterFlight(EMPTY, r, "2027-01-05"));
    expect(p.streak.last).toBe("2027-01-05");
    expect(landLeft(p, find, "2027-01-06")).toBe(p);
    // One of its stories gone in an update: it's let go.
    expect(landLeft(left, () => null, "2027-01-06")).toEqual(EMPTY);
    // One still under way stays as it is on its day. After that it's given up: what it had earned counts, the day doesn't.
    const half = withOpen(EMPTY, { ...r, at: 3, marks: r.marks.slice(0, 3), score: 450 });
    expect(landLeft(half, find, "2027-01-05")).toBe(half);
    expect(landLeft(half, find, "2027-01-06")).toEqual({ ...EMPTY, points: 450 });
    // (A free flight has no day: it waits.)
    const free = withOpen(EMPTY, { ...r, mode: "free", at: 3, marks: r.marks.slice(0, 3), score: 450 });
    expect(landLeft(free, find, "2027-01-06")).toBe(free);
  });
  it("ranks by points over time", () => {
    expect(rankOf(0)).toMatchObject({ name: "Rookie", next: "Eyebrow Raiser", share: 0 });
    expect(rankOf(2_000).name).toBe("Eyebrow Raiser");
    expect(rankOf(RANKS.at(-1)!.at + 5)).toMatchObject({ name: "Lie Detector", next: null, share: 1 });
    expect(RANKS.map((r) => r.at)).toEqual([...RANKS.map((r) => r.at)].sort((a, b) => a - b));
  });
  it("stumps a friend with the question alone, and sends the answer once they've guessed", () => {
    const [troo, lie, trio, warp, boss] = [deck.claims.find((s) => s.troo)!, deck.claims.find((s) => !s.troo)!, deck.trios[0]!, deck.warps[0]!, deck.bosses[0]!];
    for (const s of [troo, lie, trio, warp, boss, ...storiesOf(BUILT_IN)]) {
      const ask = askText(s);
      for (const told of [s.punch, s.story, s.source.url, s.source.name + ":", "TROO", "LIE"]) expect(ask, s.id).not.toContain(told);
      expect(ask.startsWith(`${s.kind === "eggs" ? "🥚" : s.emoji} `)).toBe(true);
      expect(ask.endsWith("\n\nTake a guess. No looking it up!")).toBe(true);
      expect(answerText(s)).toContain(`${s.punch} ${s.story}\n\n${s.source.name}: https`);
    }
    expect(askText(troo)).toContain(`Troo or lie?\n“${troo.say}”`);
    expect(answerText(troo)).toContain("It’s TROO.");
    expect(answerText(lie)).toContain("It’s a LIE.");
    expect(askText(warp)).toContain("What year was this?");
    expect(answerText(warp)).toContain(`It was ${warp.year}.`);
    expect(askText(trio)).toMatch(/\n1\. .*\n2\. .*\n3\. .*\n/);
    // One a friend may never have heard of starts by saying what it is.
    expect(askText({ ...trio, title: "The heist", setup: undefined })).toContain("The heist: two of these are true and one’s a lie.");
    for (const setup of ["Somebody took a truck.", "Somebody took a truck"]) expect(askText({ ...trio, title: "The heist", setup })).toContain("The heist. Somebody took a truck. Two of these are true and one’s a lie.");
    // One that ends a sentence by itself is followed by the next.
    expect(askText({ ...trio, title: "Bear or costume?", setup: undefined })).toContain("Bear or costume? Two of these are true and one’s a lie.");
    expect(askText({ ...trio, title: "Bear or costume?", setup: "It was filmed." })).toContain("Bear or costume? It was filmed. Two of these are");
    for (const s of BUILT_IN.trios) expect(askText(s)).not.toMatch(/[.!?][.:]/);
    expect(answerText(trio)).toContain(`The lie is number ${trio.says.findIndex((x) => x.lie) + 1}.`);
    // The Big One goes out as its best question, asked so that it stands on its own, and the answer says why.
    const real = BUILT_IN.bosses.find((s) => s.id === "eight-spiders-a-year")!;
    expect(askText(real)).toMatch(/Lisa Birgit Holst.*spell\?\n1\. .*\n2\. .*\n\nTake a guess/s);
    expect(answerText(real)).toMatch(/^😴 It’s number 2\. It’s an anagram.*\n\nEven the fact check was a troll\./s);
    expect(answerText(boss)).toContain(`It’s number ${boss.steps[1].right + 1}. z\n\n${boss.punch}`);
  });
  it("dares a friend with a Rush, and one to warm up on", () => {
    expect(rushText(18, null)).toBe("⚡ Troolies Rush: 18 right in 60 seconds. Beat that.");
    const troo = deck.claims.find((c) => c.troo)!;
    expect(rushText(18, troo)).toContain(`\n\nWarm up on this one. Troo or lie?\n“${troo.say}”\nTake a guess.`);
    // One that has quotes of its own has single ones inside.
    for (const c of [...BUILT_IN.claims, ...BUILT_IN.warps].filter((x) => x.say.includes("“"))) expect(askText(c), c.id).not.toMatch(/“[^”]*“/);
  });
  it("shares a flight in one glance, with something to answer for someone who has never heard of the game", () => {
    expect([0, 999, 1000, 12345.4, 1234567].map(commas)).toEqual(["0", "999", "1,000", "12,345", "1,234,567"]);
    const day = "2026-12-25";
    const stops = freeFlight(BUILT_IN, { met: {}, month: 4, rand: seeded(3) });
    const [claim, trio, fib] = (["claim", "trio", "fib"] as const).map((kind) => stops.findIndex((s, i) => i > 0 && s.kind === kind)) as [number, number, number];
    const flown = (missed: number[]) => ({ ...startRun("daily", day, stops), at: 8, marks: stops.map((s, i) => ({ id: s.id, kind: s.kind, ok: !missed.includes(i), points: 100 })) });
    const fooled = flightText(flown([claim, trio]));
    const got = stops[claim] as Claim;
    const dots = stops.map((_s, i) => (i === claim || i === trio ? "🟣" : "🟡")).join("");
    expect(fooled).toBe(`Troolies, Dec 25: 6 of 8\n${dots}\n\nThis one fooled me. Troo or lie?\n“${got.say}”\nTake a guess. No looking it up!`);
    // A Fix the Fib goes out with the fib in it.
    expect(flightText(flown([fib]))).toContain(`This one fooled me. One bit of this is a lie. Which one?\n“`);
    expect(flightText(flown([fib]))).not.toContain(headlineOf(stops[fib]!));
    // Nothing got past you: the hardest one, then.
    const all = flightText(flown([]));
    expect(all).toMatch(/^Troolies, Dec 25: 8 of 8 👀\n(🟡){8}\n\nNow you\. (Troo or lie|One bit)/u);
    const dare = dareOf(flown([]))!.story as Claim;
    expect(dare.level).toBe(Math.max(...stops.flatMap((s) => (s.kind === "claim" || s.kind === "fib" ? s.level : []))));
    for (const s of stops) for (const text of [fooled, all]) for (const told of [s.punch, s.story, s.source.url]) expect(text).not.toContain(told);
    // A free flight isn't any day's.
    expect(flightText({ ...flown([]), mode: "free" })).toMatch(/^Troolies: 8 of 8/);
    expect(gridOf([{ id: "a", kind: "warp", ok: false, points: 0, off: 20 }, { id: "b", kind: "boss", ok: true, points: 0, hits: 2 }, { id: "c", kind: "trio", ok: false, points: 0 }])).toBe("⚫🟢⚫");
  });
});

describe("each day's own planet", () => {
  const day = "2027-01-05";
  const stops = dailyFlight(deck, day);
  const on = (planet: PlanetId | null, at = 0): Run => ({ ...startRun("daily", day, stops, planet), at });
  const at = (kind: string, troo?: boolean) => stops.findIndex((s) => s.kind === kind && (troo === undefined || (s as Claim).troo === troo));
  it("is the one the day is named after", () => {
    expect(["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"].map((d) => planetOf(d).name)).toEqual(["THOR’S DAY", "LIE-DAY", "SATURN DAY", "SUN DAY", "MOON DAY", "TROOSDAY", "WHENSDAY"]);
    expect(new Set(DAY_PLANETS.map((p) => p.id)).size).toBe(7);
    for (const p of DAY_PLANETS) expect(planetBy(p.id)).toBe(p);
    expect(DAY_PLANETS.map(dayNamed)).toEqual(["Sun Day", "Moon Day", "Troosday", "Whensday", "Thor’s Day", "Lie-day", "Saturn Day"]);
    expect(planetsSeen({ "2026-12-24": 1, "2026-12-31": 1, "2027-01-01": 1 })).toEqual(new Set(["jupiter", "venus"]));
  });
  it("never changes what an answer pays: only what you know, or what there is of it", () => {
    for (const p of DAY_PLANETS) {
      expect(answer(on(p.id, at("claim", true)), true, 100).points).toBe(100);
      expect(answer(on(p.id, at("claim", false)), true, 100).points).toBe(100);
      expect(answer({ ...on(p.id, at("trio")), streak: 1 }, true, 200)).toMatchObject({ points: 400, times: 2 });
      expect(answer(on(p.id, at("warp")), true, 300).points).toBe(300);
      expect(answer(on(p.id), false, 100).points).toBe(0);
    }
  });
  it("has two of something where that's its rule", () => {
    expect([stopsOf("mercury", "warp"), stopsOf("jupiter", "boss"), stopsOf(null, "warp"), stopsOf(null, "boss")]).toEqual([2, 2, 1, 1]);
  });
  it("has Oo say something on every card of the days that are about Oo, and in the dark, and nothing anywhere else", () => {
    const say = (planet: PlanetId | null, ok: boolean, dark = false, lit = true) => voiceOf({ planet, ok, dark, lit });
    // The first thing it says on a Lie-day is that it's Lie-day.
    expect([true, false].map((ok) => voiceOf({ planet: "venus", ok, dark: false, lit: true, hello: true }))).toEqual(["liesHello", "liesHelloWrong"]);
    for (const line of [...LINES.liesHello, ...LINES.liesHelloWrong]) expect(line).toMatch(/Lie-day/);
    expect(voiceOf({ planet: "sun", ok: true, dark: false, lit: true, hello: true })).toBeNull();
    // (On those two days that's so in the dark, too.)
    expect([say("venus", true), say("venus", false), say("venus", true, true, false)]).toEqual(["liesRight", "liesWrong", "liesRight"]);
    expect([say("mars", true), say("mars", false), say("mars", false, true, false)]).toEqual(["truthsRight", "truthsWrong", "truthsWrong"]);
    // With one light just back on, or still none.
    expect([say("moon", true, true), say("moon", false, true, false), say(null, true, true, false)]).toEqual(["light", "dark", "dark"]);
    for (const planet of ["sun", "moon", "mercury", "jupiter", "saturn", null] as const) expect([say(planet, true), say(planet, false)]).toEqual([null, null]);
  });
  it("starts the Moon in the dark, where the first right answer is a light, the next takes two more and the last three, and a miss puts one out", () => {
    expect([on("moon"), on("sun"), on(null), { ...on(null), lit: [false, false, false] as Run["lit"] }].map(isDark)).toEqual([true, false, false, true]);
    const one = answer(on("moon"), true, 100);
    expect(one).toMatchObject({ relit: 0, points: 100, times: 1 });
    expect(isDark(one.run)).toBe(false);
    // Each light makes the Moon a little brighter; anywhere else it's dark only when they're all out.
    expect([[false, false, false], [true, false, false], [true, true, false], [true, true, true]].map((lit) => [on("moon"), on("sun")].map((r) => Number(darkness({ ...r, lit: lit as Run["lit"] }).toFixed(2))))).toEqual([[1, 1], [0.67, 0], [0.33, 0], [0, 0]]);
    // And every right answer can be seen to bring the next light on, there and anywhere else.
    const steps = (run: Run, n: number): [number, number][] => (n ? [[run.lit.filter(Boolean).length, Number((coming(run)?.share ?? 0).toFixed(2))], ...steps(answer(run, true, 100).run, n - 1)] : []);
    expect(steps(on("moon"), 7)).toEqual([[0, 0], [1, 0], [1, 0.5], [2, 0], [2, 0.33], [2, 0.67], [3, 0]]);
    expect(steps({ ...on("sun"), lit: [true, false, false] }, 4)).toEqual([[1, 0], [1, 0.33], [1, 0.67], [2, 0]]);
    expect([coming({ ...on("moon"), lit: [true, false, false], charge: 1 }), coming({ ...on("sun"), lit: [true, true, true], charge: 2 })]).toEqual([{ which: 1, share: 0.5 }, null]);
    expect([[true, false, false], [true, true, false]].map((lit) => Number(darkness({ ...on("moon"), lit: lit as Run["lit"], charge: 1 }).toFixed(2)))).toEqual([0.5, 0.22]);
    const rights = (run: Run, n: number): (number | null)[] => (n ? [answer(run, true, 100).relit, ...rights(answer(run, true, 100).run, n - 1)] : []);
    expect(rights(on("moon"), 7)).toEqual([0, null, 1, null, null, 2, null]);
    const all: Run = { ...on("moon"), lit: [true, true, true] };
    const miss = answer(all, false, 0).run;
    expect(miss.lit).toEqual([true, true, false]);
    expect(rights(miss, 3)).toEqual([null, null, 2]);
    // Back in the dark, one is enough again.
    const none = answer(answer(miss, false, 0).run, false, 0).run;
    expect(isDark(none)).toBe(true);
    expect(rights(none, 1)).toEqual([0]);
    // Anywhere else that takes three in a row.
    const out: Run = { ...on(null), lit: [true, true, false] };
    expect(answer(out, true, 100).relit).toBeNull();
    expect(answer(answer(answer(out, true, 100).run, true, 100).run, true, 100).relit).toBe(2);
  });
  it("says so once a gold star has gone home unused: the last answer it could go on is behind you", () => {
    const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [i] : []));
    const last = claims.at(-1)!;
    expect(homeUnused(on(null, last))).toBe("Your star went home unused. It’ll get over it.");
    expect(homeUnused(on("saturn", last))).toBe("Your stars went home unused. They’ll get over it.");
    // Not while there's one to come, on another kind of stop, or with none left.
    expect(homeUnused(on(null, claims[0]))).toBeNull();
    expect(homeUnused(on(null, stops.findIndex((s) => s.kind === "boss")))).toBeNull();
    expect(homeUnused(withStar(on(null, last), true))).toBeNull();
  });
  it("has two gold stars on Saturn, for two different answers", () => {
    const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [i] : []));
    let r = on("saturn", claims[0]);
    expect([on("saturn").stars, on("sun").stars, on(null).stars]).toEqual([2, 1, 1]);
    r = withStar(r, true);
    expect(r).toMatchObject({ stars: 1, starred: [claims[0]] });
    expect(isStarred(r)).toBe(true);
    // Not both on the same one.
    expect(canStar(r)).toBe(false);
    r = afterAnswer(answer(r, true, 100).run, true, 100);
    r = { ...r, at: claims[1]! };
    expect(canStar(r)).toBe(true);
    // With two in hand it's now or never one stop sooner.
    // Both in hand with two to go isn't the last chance yet; with one to go it is.
    expect(lastStar({ ...on("saturn"), at: claims[1]! })).toBe("Two stars, and two chances left");
    expect(lastStar({ ...on("saturn"), at: claims[2]! })).toBe("Last chance to use a star");
    expect(lastStar({ ...on("saturn"), at: claims[0]! })).toBeNull();
    expect(lastStar({ ...on("saturn"), at: claims[1]!, stars: 1 })).toBeNull();
    expect(lastStar({ ...on("saturn"), at: claims[2]!, stars: 1 })).toBe("Last chance to use your star");
    r = withStar(r, true);
    expect(answer(r, true, 100)).toMatchObject({ gold: true, points: 200 + SCORE.star[1] });
    expect(canStar({ ...r, at: claims[2]! })).toBe(false);
  });
  it("says its rule as the flight starts, and a word where the second of something comes up", () => {
    const of = (planet: PlanetId) => freeFlight(deck, { met: {}, month: 1, rand: seeded(4), planet });
    expect(ruleAt("venus", 0, stops)).toBe("LIE-DAY! Oo only lies today. Ask it anyway.");
    expect(ruleAt("venus", 1, stops)).toBeNull();
    // On the title: gold stars are news until you've flown with one.
    expect([0, 1, 2].map((n) => ruleFor(planetBy("saturn"), n))).toEqual(["New: gold stars, for when you’re sure.", "New: gold stars, for when you’re sure.", planetBy("saturn").rule]);
    expect(ruleFor(planetBy("mars"), 1)).toBe(planetBy("mars").rule);
    const warps = of("mercury");
    const [w1, w2] = warps.flatMap((s, i) => (s.kind === "warp" ? [i] : []));
    expect([ruleAt("mercury", w1!, warps), ruleAt("mercury", w2!, warps)]).toEqual([null, "Here we go again."]);
    const bosses = of("jupiter");
    const [b1, b2] = bosses.flatMap((s, i) => (s.kind === "boss" ? [i] : []));
    expect([ruleAt("jupiter", b1!, bosses), ruleAt("jupiter", b2!, bosses)]).toEqual([null, "And the second strike."]);
    expect(ruleAt(null, 0, stops)).toBeNull();
    expect(ruleAt("mars", 0, stops, true)).toBe("OFF TO MARS! Oo can’t lie here. Ask it once.");
    // On one line of the smallest iPhone.
    for (const p of DAY_PLANETS) for (const free of [true, false]) expect(ruleAt(p.id, 0, stops, free)!.length).toBeLessThanOrEqual(56);
  });
  it("lets you ask Oo about any Troo or Lie, once a flight: mostly it's honest, and one time in three it's bluffing", () => {
    const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [i] : []));
    const flights = many(200, (i) => tipsFor(stops, "jupiter", seeded(i + 1)));
    for (const t of flights) expect(t.map((x) => x.at)).toEqual(claims);
    const bluffs = flights.flat().filter((t) => t.bluff).length / flights.flat().length;
    expect(bluffs).toBeGreaterThan(0.27);
    expect(bluffs).toBeLessThan(0.4);
    // The same for everyone on the same day.
    expect(tipsFor(stops, "jupiter", seeded(3))).toEqual(tipsFor(stops, "jupiter", seeded(3)));
    // On your very first flight it offers from the third on, and it's bluffing.
    expect(tipsFor(stops, null, seeded(4), true)).toEqual(claims.slice(2).map((at) => ({ at, bluff: true })));
  });
  it("has Oo honest on Mars, lying on Venus, and there to be asked all the way on the Sun", () => {
    const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [i] : []));
    for (let i = 1; i < 60; i++) {
      for (const [planet, bluff] of [["mars", false], ["venus", true]] as const) expect(tipsFor(stops, planet, seeded(i))).toEqual(claims.map((at) => ({ at, bluff })));
      // On the Sun one of every two is a bluff: whoever watches Oo's eyes gets something for it.
      const sun = tipsFor(stops, "sun", seeded(i));
      expect(sun.map((t) => t.at)).toEqual(claims);
      for (let at = 1; at < sun.length; at += 2) expect(sun[at]!.bluff).toBe(!sun[at - 1]!.bluff);
    }
    expect(tipsFor([], "sun", seeded(3))).toEqual([]);
    expect(tipsFor([], "venus", seeded(3))).toEqual([]);
    const asks = (planet: PlanetId | null, first = false) => startRun("daily", day, stops, planet, tipsFor(stops, planet, seeded(1), first)).asks;
    expect([asks(null, true), asks("moon"), asks("mars"), asks("venus"), asks("sun")]).toEqual([1, 1, 1, 1, claims.length]);
    expect(startRun("daily", day, stops).asks).toBe(0);
  });
  it("takes half the points for being told, nothing for seeing through a bluff, and says nothing unless it's asked", () => {
    const first = at("claim");
    const told = (bluff: boolean): Run => ({ ...on(null, first), tips: [{ at: first, bluff }], asks: 1, marks: many(first, (i) => ({ id: `m${i}`, kind: "claim" as const, ok: true, points: 0 })) });
    // Not asked: it's worth what it always is, whatever Oo would have said.
    expect([tipOn(told(true)), canAsk(told(true)), answer(told(true), true, 100).points, answer(told(true), true, 100).called]).toEqual([null, true, 100, false]);
    expect(tipOn(ask(told(true)))).toEqual({ at: first, bluff: true });
    expect(answer(ask(told(false)), true, 100)).toMatchObject({ called: false, points: 50 });
    expect(answer(ask(told(true)), true, 100)).toMatchObject({ called: true, points: 100 });
    expect(answer(ask(told(true)), false, 100)).toMatchObject({ called: false, points: 0 });
    // Once, and about the stop you're at.
    const asked = ask(told(false));
    expect(asked).toMatchObject({ asks: 0, asked: [first] });
    expect([canAsk(asked), ask(asked), tipOn({ ...asked, at: first + 1 })]).toEqual([false, asked, null]);
    const later = { ...told(true), at: at("trio") };
    expect([canAsk(later), ask(later)]).toEqual([false, later]);
    // Your star is for what you know yourself: never on one you asked about, nor the other way around.
    const starry = { ...told(false), stars: 1 };
    expect([canStar(starry), canStar(ask(starry)), canAsk(withStar(starry, true))]).toEqual([true, false, false]);
    const s = stops[first]!;
    expect(afterStop(afterStop(EMPTY, s, true, day, { called: true }), s, true, day).called).toBe(1);
  });
  it("gives up a free flight left partway for a new one, and keeps what it earned", () => {
    const r = afterAnswer(answer({ ...on(null), mode: "free" }, true, 100).run, true, 100);
    const kept = withOpen(EMPTY, r);
    expect(givenUp(kept)).toMatchObject({ points: 100, open: {}, flights: 0 });
    expect(givenUp(EMPTY)).toBe(EMPTY);
    // The day's own stays as it is.
    const daily = withOpen(EMPTY, afterAnswer(answer(on(null), true, 100).run, true, 100));
    expect(givenUp(daily)).toBe(daily);
  });
  it("goes on with its stories told the way they were, when it's left partway", () => {
    const turned = flipped(BUILT_IN.claims[2]!);
    const flight = [BUILT_IN.claims[0]!, turned, BUILT_IN.trios[0]!];
    const r = afterAnswer(answer({ ...on(null), stops: flight }, true, 100).run, true, 100);
    const find = (id: string) => storyOf(BUILT_IN, id);
    expect(resumed(readProgress(JSON.stringify(withOpen(EMPTY, r))), "daily", day, find)?.stops).toEqual(flight);
    expect(toldAs("nobody~", find)).toBeNull();
    expect(toldAs(`${BUILT_IN.trios[0]!.id}~`, find)).toBe(BUILT_IN.trios[0]);
  });
  it("is kept with a flight left partway, its stars and Oo's tips too, and one kept from before there were any has none", () => {
    const tips = [{ at: 1, bluff: true }];
    const r = afterAnswer(answer({ ...on("moon"), tips, asks: 1 }, true, 100).run, true, 100);
    const back = (p: Progress) => resumed(readProgress(JSON.stringify(p)), "daily", day, (id) => storyOf(deck, id));
    expect(back(withOpen(EMPTY, r))).toMatchObject({ planet: "moon", tips, asks: 1, asked: [], stars: 1, starred: [] });
    // Asked, and left before answering: it was asked.
    expect(back(withOpen(EMPTY, ask(r)))).toMatchObject({ tips, asks: 0, asked: [1] });
    const kept = readProgress(JSON.stringify(withOpen(EMPTY, r)));
    const { planet: _none, tips: _either, asks: _of, asked: _them, stars: _nor, starred: _these, ...old } = kept.open.daily!;
    expect(resumed(readProgress(JSON.stringify({ ...kept, open: { daily: old } })), "daily", day, (id) => storyOf(deck, id))).toMatchObject({ planet: null, tips: [], asks: 0, asked: [], stars: 0, starred: [] });
    // A star that was put on an answer stays with it.
    const claimed = afterAnswer(answer(withStar({ ...on("saturn"), stops: [stops[at("claim")]!, ...stops.filter((_s, i) => i !== at("claim"))] }, true), true, 100).run, true, 100);
    expect(resumed(readProgress(JSON.stringify(withOpen(EMPTY, claimed))), "daily", day, (id) => storyOf(deck, id))).toMatchObject({ stars: 1, starred: [0] });
    expect(resumed(readProgress(JSON.stringify({ ...kept, open: { daily: { ...old, planet: "pluto" } } })), "daily", day, (id) => storyOf(deck, id))?.planet).toBeNull();
  });
});

describe("what's said as a stop is answered", () => {
  it("says each line in turn, so none comes back before the others have had theirs", () => {
    for (const kind of Object.keys(LINES) as LineKind[]) {
      const n = LINES[kind].length;
      const said = many(n * 3, () => nextOf(kind));
      for (let i = 0; i + n <= said.length; i++) expect(new Set(said.slice(i, i + n)).size).toBe(n);
    }
  });
  it("goes on from there the next time the app starts, so what Oo said yesterday isn't said today", () => {
    const n = LINES.right.length;
    const yesterday = many(n - 3, () => nextOf("right"));
    const kept = readProgress(JSON.stringify({ ...EMPTY, said: turnsSoFar() })).said;
    many(5, () => nextOf("right"));
    takeTurnsFrom(kept);
    const today = many(3, () => nextOf("right"));
    expect(new Set([...yesterday, ...today]).size).toBe(n);
    // Anything broken is left out.
    expect(readProgress(JSON.stringify({ ...EMPTY, said: { helped: 4, right: -1, dark: 1.5, nobody: 3, fell: "2" } })).said).toEqual({ helped: 4 });
    expect(readProgress(JSON.stringify({ ...EMPTY, said: null })).said).toEqual({});
  });
  it("keeps the stamps short and in capitals, and the words on one line", () => {
    const stamps = [...LINES.right, ...LINES.helped, ...LINES.fell, ...LINES.doubted, ...LINES.popped, ...LINES.missed, ...LINES.solved, ...LINES.away, ...LINES.golden, ...LINES.revenge, ...LINES.again, ...LINES.onto, ...LINES.tricked];
    for (const s of stamps) {
      expect(s).toBe(s.toUpperCase());
      expect(s.length).toBeLessThanOrEqual(12);
    }
    for (const w of [...LINES.exact, ...LINES.toasted, ...LINES.clean, ...LINES.forgiven, ...LINES.settled]) expect(w.length, w).toBeLessThanOrEqual(25);
    // In Oo's little speech bubble, and beside it on the answer card.
    for (const w of LINES.oath) expect(w.length, w).toBeLessThanOrEqual(20);
    for (const w of [...LINES.called, ...LINES.bluffed, ...LINES.honest, ...LINES.ignored]) expect(w.length, w).toBeLessThanOrEqual(28);
    for (const w of [LINES.liesRight, LINES.liesWrong, LINES.truthsRight, LINES.truthsWrong, LINES.dark, LINES.light].flat()) expect(w.length, w).toBeLessThanOrEqual(28);
    for (const w of Object.values(LINES).flat()) expect(w).not.toMatch(/['"]|viral|scoop/i);
  });
  it("breaks a line at the end of a sentence, not at a Mr.", () => {
    expect(inTwo("He was asleep. He’s fine.", 260, 26)).toBe("He was asleep.\nHe’s fine.");
    expect(inTwo("That’s Mr. Peanut’s monocle.", 200, 26)).not.toContain("\n");
    expect(inTwo("That’s Mr. Peanut’s monocle.", 200, 26)).toContain("Mr.\u00a0Peanut’s");
  });
  it("sets a sentence in lines about as long as each other, on no more of them", () => {
    const password = unstranded("The password for the Louvre’s security camera server was once “LOUVRE.”");
    // On one line it has all the room there is; on more, only as much as that many lines take.
    expect(evenWidth("He was asleep.", 317, 23.5)).toBe(317);
    // What's held together is never cut in two for it.
    expect(evenWidth(unstranded("It’s about 4 percent done."), 254, 23.5)).toBeGreaterThan(23.5 * lineWidth("4 percent done.") * 0.95);
    const wide = evenWidth(password, 317, 23.5);
    expect(wide).toBeLessThan(317);
    expect(wide).toBeGreaterThan(317 * 0.6);
    let [left, evened, longer] = [0, 0, 0];
    const says = [...BUILT_IN.claims.map((s) => s.say), ...BUILT_IN.claims.map((s) => flipped(s).say)];
    for (const say of says) {
      const text = unstranded(say);
      const size = claimSize(say.length, false);
      const width = evenWidth(text, 317, size);
      expect(width).toBeLessThanOrEqual(317);
      const [was, now] = [linesIn(text, 317 / size), linesIn(text, width / size)];
      longer += now.length > was.length ? 1 : 0;
      expect(now.length, say).toBeLessThanOrEqual(was.length + 1);
      const ragged = (lines: number[]) => Math.min(...lines) < 0.6 * Math.max(...lines);
      left += ragged(was) ? 1 : 0;
      evened += ragged(now) ? 1 : 0;
    }
    // Left alone, more than two in five have a line much shorter than the others; evened out, one in nine. (Next to none takes a line more for it.)
    expect(left / says.length).toBeGreaterThan(0.4);
    expect(evened / says.length).toBeLessThan(0.12);
    expect(longer / says.length).toBeLessThan(0.04);
  });
  it("holds the points to the last of the words, unless they'd be cut in two for it", () => {
    // Every line it's said in, on a phone of the usual size; and next to Oo on the smallest one, in the largest text.
    const lines = [LINES.exact, LINES.toasted, LINES.clean, LINES.forgiven, LINES.settled, LINES.liesRight, LINES.truthsRight].flat().map((s) => unstranded(s));
    for (const line of lines) expect(pointsBeside(line, "+1,000", 393 - 40 - 6 - 118, 1), line).toBe(true);
    const small = (line: string, points: string) => pointsBeside(unstranded(line), points, 191.3, 1.25);
    expect(small("Do you own a DeLorean?", "+1,000")).toBe(false);
    expect(small("Do you own a DeLorean?", "+50")).toBe(true);
    expect(small("Right on the year!", "+300")).toBe(true);
    // A sentence held together whole counts as one word.
    expect(pointsBeside("It’s\u00a0a\u00a0lie.", "+1,000", 160, 1)).toBe(false);
    expect(pointsBeside("It’s a lie.", "+1,000", 160, 1)).toBe(true);
  });
  it("has stamps of their own for the star, a rematch and what Oo told you", () => {
    const plain = { ok: true, troo: false, golden: false, rematch: false, asked: null };
    const [bluff, honest] = [{ bluff: true }, { bluff: false }];
    expect(LINES.golden).toContain(stampFor({ ...plain, golden: true }));
    expect(LINES.revenge).toContain(stampFor({ ...plain, rematch: true }));
    expect(LINES.onto).toContain(stampFor({ ...plain, asked: bluff }));
    // Told, it isn't a revenge.
    for (const rematch of [true, false]) expect(LINES.helped).toContain(stampFor({ ...plain, rematch, asked: honest }));
    expect(LINES.again).toContain(stampFor({ ...plain, ok: false, rematch: true }));
    expect(LINES.tricked).toContain(stampFor({ ...plain, ok: false, asked: bluff }));
    expect(LINES.fell).toContain(stampFor({ ...plain, ok: false, asked: honest }));
    expect(LINES.fell).toContain(stampFor({ ...plain, ok: false }));
    expect(LINES.doubted).toContain(stampFor({ ...plain, ok: false, troo: true }));
    expect(LINES.right).toContain(stampFor(plain));
  });
});

describe("the line under Troolies' title", () => {
  it("is what the game says of itself until a flight has landed, and then a different one each visit", () => {
    expect(tagline("2027-03-09", 4, true)).toBe("The truth is weirder.");
    // (Every one of them, before any comes back: over the days, too.)
    const seen = many(LINES.title.length + 1, (visit) => tagline("2027-03-09", visit, false));
    expect(new Set(seen).size).toBe(seen.length);
    // The first of a day says how that day got its name.
    expect(tagline("2027-03-09", 0, false)).toBe("Mars’s day, at least in Spain.");
    expect(tagline("2027-03-10", 1, false)).not.toBe(tagline("2027-03-09", 1, false));
    // Also with the iPhone's clock set to before the first flight.
    expect(LINES.title).toContain(tagline("2020-01-07", 1, false));
  });
  it("has a few days with a line of their own", () => {
    expect(tagline("2027-04-01", 0, false)).toBe("Trust nobody. Especially today.");
    expect(LINES.title).toContain(tagline("2027-04-01", 1, false));
    expect(tagline("2028-02-29", 0, false)).toBe("Yes, today is real.");
  });
  it("counts what you caught with troonooz itself this week, the second time you come by", () => {
    const now = new Date("2027-03-09T20:00:00Z");
    const review = (rating: OverallRating, daysAgo: number, demo = false) => ({ rating, demo, created_at: new Date(now.getTime() - daysAgo * 86_400_000).toISOString() });
    const lie = review("untrustworthy", 2);
    expect(realLine([lie, review("trustworthy", 1), review("untrustworthy", 8), review("untrustworthy", 1, true)], now)).toBe("You caught a real lie this week.");
    expect(realLine(many(9, () => lie), now)).toBe("You caught 9 real lies this week.");
    expect(realLine(many(50, () => lie), now)).toBe("50 real lies in a week. Wow.");
    expect(realLine(many(3, () => review("trustworthy", 1)), now)).toBe("3 reviews, no lies. Suspicious.");
    expect(realLine([review("mostly_trustworthy", 1), ...many(2, () => review("trustworthy", 1))], now)).toBe("3 reviews, no lies. Suspicious.");
    // (One that's half wrong is no lie, but it isn't "no lies" either.)
    for (const rating of ["questionable", "mixed", "unverifiable"] as const) expect(realLine([review(rating, 1), ...many(4, () => review("trustworthy", 1))], now)).toBeNull();
    // Nothing lately, or nothing that could be verified: then it's a line like any other.
    for (const none of [null, [], [review("trustworthy", 1)], many(4, () => review("nothing_to_check", 1)), many(4, () => review("untrustworthy", -1))]) expect(realLine(none, now)).toBeNull();
    const real = realLine([lie], now);
    expect([0, 1, 2].map((visit) => tagline("2027-03-09", visit, false, null, real) === real)).toEqual([false, true, false]);
    expect(tagline("2027-03-09", 1, true, null, real)).toBe("The truth is weirder.");
    for (const n of [1, 9, 50]) expect(realLine(many(n, () => lie), now)!.length).toBeLessThanOrEqual(33);
    expect(realLine(many(50, () => review("trustworthy", 1)), now)!.length).toBeLessThanOrEqual(33);
  });
  it("fits on one line of the smallest iPhone, in the app's own spelling", () => {
    for (const line of [...LINES.title, ...Object.values(DAY_LINES), ...DAY_PLANETS.map((p) => p.why)]) {
      expect(line.length, line).toBeLessThanOrEqual(33);
      expect(line, line).not.toMatch(/['"]|viral|scoop/i);
    }
    expect(new Set(LINES.title).size).toBe(LINES.title.length);
  });
});

describe("Troolies' sky", () => {
  it("draws the same thing over and over, each at its own moment, from one value", () => {
    const at = [0, 0.3, 0.62, 1];
    const values = [0.4, 1, 0.9, 0.4];
    const read = (xs: readonly number[], ys: readonly number[], x: number) => {
      const i = Math.max(1, xs.findIndex((v) => v >= x));
      return ys[i - 1]! + ((ys[i]! - ys[i - 1]!) * (x - xs[i - 1]!)) / (xs[i]! - xs[i - 1]!);
    };
    for (const phase of [0, 0.01, 0.3, 0.38, 0.5, 0.7, 0.999, 1.25, -0.25]) {
      const r = outOfStep(phase, at, values);
      expect(r.inputRange[0]).toBe(0);
      expect(r.inputRange.at(-1)).toBe(1);
      expect(r.outputRange).toHaveLength(r.inputRange.length);
      for (let i = 1; i < r.inputRange.length; i++) expect(r.inputRange[i]!).toBeGreaterThan(r.inputRange[i - 1]!);
      for (const t of [0.02, 0.21, 0.44, 0.63, 0.86, 0.97]) {
        const u = (((t + phase) % 1) + 1) % 1;
        expect(read(r.inputRange, r.outputRange, t)).toBeCloseTo(read(at, values, u), 2);
      }
    }
    // One that ends elsewhere than it began jumps back, all at once.
    const jump = outOfStep(0.25, [0, 1], [0, 10]);
    expect(read(jump.inputRange, jump.outputRange, 0.74)).toBeCloseTo(9.9, 1);
    expect(read(jump.inputRange, jump.outputRange, 0.76)).toBeCloseTo(0.1, 1);
  });

  it("brings stars from far away to right past you at a steady speed", () => {
    expect(nearness(0)).toBe(1);
    expect(nearness(1)).toBeCloseTo(1 / (1 - WARP.deep));
    expect(NEAR_AT[0]).toBe(0);
    expect(NEAR_AT.at(-1)).toBe(1);
    expect([...NEAR_AT].sort((a, b) => a - b)).toEqual([...NEAR_AT]);
    const shells = makeShells();
    expect(shells).toHaveLength(WARP.shells);
    expect(shells).toEqual(makeShells());
    for (const s of shells.flatMap((x) => x.stars)) {
      expect(s.r).toBeGreaterThan(0.05);
      expect(s.r).toBeLessThanOrEqual(1);
    }
  });
  it("reads a flick, slow or fast, and lets you change your mind", () => {
    expect(flickSide(-70, -40, 0, 0)).toBe(-1);
    expect(flickSide(70, -40, 0, 0)).toBe(1);
    expect(flickSide(12, -30, 0.9, -1.2)).toBe(1);
    expect(flickSide(5, -160, 0, -1)).toBe(0);
    expect(flickSide(20, 5, 0, 0)).toBe(0);
    expect(flickSide(60, 160, 0, 0.2)).toBe(0);
    // With three to throw at, the way to the middle one is up, a thumb's curve included, and the ones beside it are farther to a side than that.
    for (const [dx, dy, vx, vy] of [[0, -120, 0, 0], [-35, -140, 0, 0], [35, -140, 0, 0], [20, -98, 0.35, -0.9], [2, -24, 0, -1]] as const) expect(flickAhead(dx, dy, vx, vy), `${dx}, ${dy}`).toBe(true);
    for (const [dx, dy, vx, vy] of [[-92, -155, 0, 0], [92, -155, 0, 0], [-20, -34, -0.6, -1], [0, 80, 0, 0], [0, -30, 0, 0], [0, 0, 0, 0]] as const) expect(flickAhead(dx, dy, vx, vy), `${dx}, ${dy}`).toBe(false);
    // The last throw at The Big One goes up: flicked, dragged, or just tapped, but not pulled down or aside.
    expect(flickUp(6, -120, 0, 0)).toBe(true);
    expect(flickUp(3, -20, 0, -1.1)).toBe(true);
    expect(flickUp(2, 3, 0, 0)).toBe(true);
    expect(flickUp(0, 70, 0, 0.4)).toBe(false);
    expect(flickUp(80, -10, 0, 0)).toBe(false);
    expect(leanOf(-500)).toBe(-1);
    expect(leanOf(0)).toBe(0);
  });
  it("spins the dial through the years, and never starts on the answer", () => {
    expect(pointsPerYear(2000, 2026)).toBe(11);
    expect(pointsPerYear(1900, 2026)).toBe(4.2);
    expect(yearAfter(2000, -110, 11, 1990, 2026)).toBe(2010);
    expect(yearAfter(2000, 9999, 11, 1990, 2026)).toBe(1990);
    // Where it starts isn't a hit already, nor right beside one; and it's nowhere in particular.
    const starts = many(300, (i) => startYear(1900, 2026, 1966, 13, i + 1));
    for (const y of starts) expect(Math.abs(y - 1966)).toBeGreaterThan(16);
    expect(startYear(1900, 2026, 1966, 13, 7)).toBe(startYear(1900, 2026, 1966, 13, 7));
    expect([Math.min(...starts) < 1920, Math.max(...starts) > 2006]).toEqual([true, true]);
    expect(Math.abs(starts.filter((y) => y > 1966).length / 300 - 0.46)).toBeLessThan(0.1);
    expect(startYear(2000, 2006, 2002, 9, 1)).toBe(2006);
    expect(labeledYears(1995, 2026)).toEqual([1995, 2000, 2005, 2010, 2015, 2020, 2025]);
    expect(labeledYears(1901, 2000)).toEqual([1920, 1940, 1960, 1980, 2000]);
  });
  it("lays each topic's corner flat on the globe, and finds the star you tap", () => {
    const stars = TOPIC_IDS.flatMap((topic) => starsIn(topic, 32).at.map(([x, y], i) => ({ topic, i, corner: cornerOf(topic), spot: { u: x * GLOBE.wide, v: y * GLOBE.wide } })));
    // The patch's own math agrees with where the star really is on the sphere, near the middle of its corner.
    const onSphere = (lon: number, lat: number, yaw: number) => {
      const around = Math.cos(lat) * Math.cos(lon + yaw);
      return { x: Math.cos(lat) * Math.sin(lon + yaw), y: -(Math.sin(lat) * Math.cos(GLOBE.tilt) - around * Math.sin(GLOBE.tilt)) };
    };
    for (const s of stars.filter((q) => Math.hypot(q.spot.u, q.spot.v) < 0.3))
      for (const yaw of [-0.5, 0, 0.7]) {
        const flat = starAt(s.corner, s.spot, yaw - s.corner.lon);
        const real = onSphere(s.corner.lon + s.spot.u / Math.cos(s.corner.lat), s.corner.lat + s.spot.v, yaw - s.corner.lon);
        expect(Math.hypot(flat.x - real.x, flat.y - real.y)).toBeLessThan(0.075);
      }
    const it = stars[42]!;
    const yaw = 0.2 - it.corner.lon;
    const p = starAt(it.corner, it.spot, yaw);
    expect(p.z).toBeGreaterThan(0.5);
    expect(starNear(stars, p.x + 0.01, p.y, yaw, 0.12)).toBe(it);
    expect(starNear(stars, 3, 3, yaw, 0.12)).toBeNull();
    const turn = overTurn((y) => cornerPose(it.corner, y).x);
    expect(turn.outputRange[0]).toBeCloseTo(turn.outputRange.at(-1)!);
    // Turning to the front goes the short way around.
    for (const topic of TOPIC_IDS) {
      const t = turnToFront(cornerOf(topic), 3.3);
      expect(Math.abs(t - 3.3)).toBeLessThanOrEqual(0.5);
      expect(cornerPose(cornerOf(topic), t * Math.PI * 2).x).toBeCloseTo(0);
      expect(cornerPose(cornerOf(topic), t * Math.PI * 2).z).toBeGreaterThan(0.6);
    }
  });
  it("bursts evenly all around", () => {
    const shards = makeShards(16, 5);
    expect(shards).toHaveLength(16);
    expect(Math.abs(shards.reduce((s, p) => s + p.x, 0))).toBeLessThan(3);
    expect(shards).toEqual(makeShards(16, 5));
  });
  it("fits every iPhone and an iPad, with nothing on top of anything else", () => {
    const phones = [
      { w: 375, h: 667, top: 20, bottom: 0 },
      { w: 375, h: 812, top: 50, bottom: 34 },
      { w: 393, h: 852, top: 59, bottom: 34 },
      { w: 440, h: 956, top: 62, bottom: 34 },
      { w: 820, h: 1180, top: 24, bottom: 20 },
    ];
    for (const f of phones) {
      const l = layoutFor(f);
      expect(l.cw).toBeLessThanOrEqual(COLUMN);
      expect(l.hud.y).toBeGreaterThanOrEqual(f.top);
      expect(l.portal.y - l.portal.size / 2).toBeGreaterThan(l.route);
      expect(l.portal.lie - l.portal.size / 2).toBeGreaterThanOrEqual(l.left);
      expect(l.portal.troo + l.portal.size / 2).toBeLessThanOrEqual(l.left + l.cw);
      expect(l.claim.y).toBeGreaterThan(l.portal.y + l.portal.size / 2);
      expect(l.claim.h).toBeGreaterThan(200);
      expect(l.bubble.y + l.bubble.size / 2).toBeLessThan(f.h - f.bottom);
      expect(l.next.y + l.next.h).toBeLessThanOrEqual(f.h - f.bottom);
      expect(l.stage.h).toBeGreaterThan(400);
      const tops = trioTops(l, l.route + 120, 96);
      expect(tops[2]! + 96).toBeLessThanOrEqual(l.next.y + l.next.h);
      expect(tops[1]! - tops[0]!).toBeGreaterThanOrEqual(96 + 8);
      // The Big One: its planet is under the route and on the screen, Oo has room at its left, and there's room under it for a question, two answers and the bubble; the last time, it hangs clear of the bubble.
      const big = bossSpots(l);
      expect(big.y - big.size / 2).toBeGreaterThan(l.route);
      expect(big.x + big.size / 2).toBeLessThanOrEqual(l.left + l.cw);
      expect(big.x - big.size / 2 - l.left).toBeGreaterThan(l.small ? 95 : 110);
      expect(l.bubble.y - l.bubble.size / 2 - big.below).toBeGreaterThan(250);
      expect(big.last.y + big.size * 0.61).toBeLessThan(l.bubble.y - l.bubble.size / 2 - 60);
      expect(big.last.y - big.size * 0.61).toBeGreaterThan(l.route);
    }
    expect(claimSize(88, false)).toBeLessThan(claimSize(30, false));
    // The big words are sized by the letters they're made of.
    expect(wordWidth("REVENGE")).toBeGreaterThan(wordWidth("AGAIN?!"));
    expect(wordWidth("NAILED IT")).toBeLessThan(wordWidth("GOT AWAY"));
  });

  it("puts a page as tall as the largest iPhone's in the middle of an iPad, and is the whole screen of an iPhone", () => {
    for (const f of [{ w: 375, h: 667, top: 20, bottom: 0 }, { w: 393, h: 852, top: 59, bottom: 34 }, { w: 440, h: 956, top: 62, bottom: 34 }]) {
      const l = layoutFor(f);
      expect([l.page.y, l.page.h, l.top, l.bottom]).toEqual([0, f.h, f.top, f.bottom]);
    }
    for (const f of [{ w: 744, h: 1133, top: 24, bottom: 20 }, { w: 820, h: 1180, top: 24, bottom: 20 }, { w: 1032, h: 1376, top: 24, bottom: 20 }]) {
      const l = layoutFor(f);
      expect(Math.abs(l.h - l.top - l.bottom - PAGE)).toBeLessThanOrEqual(1);
      // As much room over it as under it, and nothing off it.
      expect(l.top - f.top).toBe(l.bottom - f.bottom);
      expect(l.hud.y).toBeGreaterThanOrEqual(l.top);
      expect(l.next.y + l.next.h).toBeLessThanOrEqual(l.h - l.bottom);
      expect(l.next.y - l.hud.y).toBeLessThan(PAGE);
    }
  });

  it("puts the punch of a landing's joke on a line of its own, where there's room for that", () => {
    for (const text of Object.values(LANDINGS).flat()) {
      for (const [wide, size] of [[345, 17], [272, 17], [345, 21.25]] as const) {
        const lines = inTwo(text, wide, size * LIGHTER);
        expect(lines.replace(/[\n\u00a0]/g, " ")).toBe(text);
        if (lines.includes("\n")) expect(Math.max(...lines.split("\n").map(lineWidth)) * size * LIGHTER, lines).toBeLessThanOrEqual(wide);
        if (lines.includes("\n")) expect(lines).toMatch(/[.!?]\n/);
      }
    }
    expect(inTwo("You trusted Oo. Oo is sorry. Oo is also laughing.", 345, 17)).toBe("You trusted Oo. Oo is sorry.\nOo is also laughing.");
    expect(inTwo("You lit up the whole runway.", 345, 17)).toBe("You lit up the whole\u00a0runway.");
    // In a bubble that's always the same size, only where there's room for it.
    expect(saidIn("My cousin believed this one. Find all 3.", 290, 38, [15, 14])).toEqual({ text: "My cousin believed this one.\nFind all 3.", size: 15 });
    expect(saidIn("My cousin believed this one. Find all 3.", 290, 22, [15, 12])).toEqual({ text: "My cousin believed this one. Find\u00a0all\u00a03.", size: 12 });
  });
  it("writes an answer with a long word smaller rather than cutting the word in two", () => {
    expect(wordsSize("The governor of the island", 130, 17.5, 11)).toBe(17.5);
    for (const wide of [148, 130, 121, 97]) {
      const size = wordsSize("Cryptocurrency donations", wide, 17.5, 11);
      expect(size).toBeLessThan(17.5);
      expect(size * lineWidth("Cryptocurrency")).toBeLessThanOrEqual(wide + 0.01);
    }
    // A word with a hyphen can go on two lines at it.
    expect(wordsSize("Glow-in-the-dark paint", 97, 17.5, 11)).toBe(17.5);
    expect(wordsSize("Extraterrestrials", 60, 17.5, 11)).toBe(11);
    // Two held together by a no-break space are as one.
    expect(wordsSize("a chess\u00a0machine", 90, 17.5, 11)).toBeLessThan(wordsSize("a chess machine", 90, 17.5, 11));
  });
  it("lays out the foot of a story so that its page's name is whole, and never too small to read", () => {
    const pages = [...new Set(storiesOf(BUILT_IN).map((s) => s.source.name))];
    for (const width of [241, 253, 297, 312, 349, 380])
      for (const grown of [1, 1.15, 1.25])
        for (const button of [{ letters: 14.5 * Math.min(grown, 1.15), around: 26.4 }, { letters: 15 * grown, around: 0 }, null])
          for (const name of pages) {
            const { size, stacked } = footOf([name], width, 15.5, grown, button);
            const room = button && !stacked ? width - LINKS.gap - lineWidth("Send the answer") * LIGHTER * button.letters - button.around : width;
            for (const word of `${name}\u00a0›`.split(/[ -]/)) expect(lineWidth(word) * LIGHTER * size * grown, `${word} in ${room}`).toBeLessThanOrEqual(room + 0.01);
            expect(size).toBeGreaterThanOrEqual(LINKS.least);
          }
    // Side by side on nearly every iPhone, at full size; the button under it only where a long name would be too small.
    const card = { letters: 14.5, around: 26.4 };
    expect(footOf(["Olympics.com"], 312, 15.5, 1, card)).toEqual({ size: 15.5, stacked: false });
    expect(footOf(["Olympics.com"], 253, 15.5, 1, card)).toMatchObject({ stacked: false });
    expect(footOf(["BleepingComputer"], 253, 15.5, 1, card)).toEqual({ size: 15.5, stacked: true });
    // An egg stop's two pages are as large as each other.
    expect(footOf(["NASA", "Computerworld"], 297, 15.5, 1.25, card).size).toBe(footOf(["Computerworld"], 297, 15.5, 1.25, card).size);
  });

  it("keeps every planet's note on one line, on the smallest iPhone too", () => {
    const width = layoutFor({ w: 375, h: 667, top: 20, bottom: 0 }).cw - 24;
    for (const { id } of DAY_PLANETS)
      for (const free of [false, true]) {
        const note = ruleAt(id, 0, [], free)!;
        expect(noteSize(note, width) * lineWidth(note), note).toBeLessThanOrEqual(width);
      }
    for (const stars of [1, 2]) {
      const note = homeUnused({ stops: [{ kind: "claim" }] as Run["stops"], at: 0, stars })!;
      expect(noteSize(note, width) * lineWidth(note), note).toBeLessThanOrEqual(width);
    }
    expect(noteSize("A light went out.", width)).toBe(NOTE.size);
  });
});

describe("flying into Troolies and back out", () => {
  it("opens over the app, tells whoever is listening, and says nothing twice", () => {
    let told = 0;
    const stop = onTroolies(() => told++);
    openTroolies();
    openTroolies();
    expect(trooliesOpen()).toBe(true);
    closeTroolies();
    closeTroolies();
    stop();
    openTroolies();
    closeTroolies();
    expect(told).toBe(2);
  });
  it("closes when you go to another page, but not as the app itself opens", () => {
    expect(closesOn("/history", "/report/[id]")).toBe(true);
    expect(closesOn("/", "/scan")).toBe(true);
    // A link to the game: its page gives way to the main screen, and that to HQ.
    expect([closesOn("/troolies", "/"), closesOn("/", "/history"), closesOn("/history", "/history")]).toEqual([false, false, false]);
    // The link again, with the game open already.
    expect([closesOn("/history", "/troolies"), closesOn("/troolies", "/history")]).toEqual([false, false]);
  });
  it("goes back out into the card it came from, the name landing on the card's own", () => {
    const screen = { w: 393, h: 852 };
    const card = { x: 32, y: 640, w: 329, h: 158 };
    const came = { card, name: { y: 662, size: 43.7 } };
    const name = { y: 118, size: 52 };
    const way = wayOut(screen, came, name);
    // Where a point of the game's screen is drawn, `u` of the way.
    const drawn = (px: number, py: number, u: number) => {
      const o = outAt(way, u);
      return { x: screen.w / 2 + (px - screen.w / 2) * o.scale + o.x, y: screen.h / 2 + (py - screen.h / 2) * o.scale + o.y };
    };
    expect(outAt(way, 0)).toMatchObject({ scale: 1, x: 0, y: 0, top: 0, bottom: 0, side: 0, opacity: 1 });
    // In the end the name is on the card's name, and what's left of the screen is the card's own size.
    expect(drawn(196.5, name.y, 1).y).toBeCloseTo(came.name.y, 6);
    expect(way.k * name.size).toBeCloseTo(came.name.size, 6);
    const end = outAt(way, 1);
    expect(drawn(0, end.top, 1).y).toBeCloseTo(card.y, 6);
    expect(drawn(0, screen.h - end.bottom, 1).y).toBeCloseTo(card.y + card.h, 6);
    expect(end.opacity).toBe(0);
    expect(end.behind).toBe(1);
    // The card, drawn bigger on the way like everything around it, never shows around the screen that's landing on it.
    for (let u = 0; u <= 1; u += 0.05) {
      const o = outAt(way, u);
      const mid = { x: way.at.x, y: way.at.y };
      expect(drawn(o.side, 0, u).x).toBeLessThanOrEqual(mid.x - (card.w / 2) * o.behind + 1.5);
      expect(drawn(0, o.top, u).y).toBeLessThanOrEqual(mid.y - (card.h / 2) * o.behind + 0.5);
      expect(drawn(0, screen.h - o.bottom, u).y).toBeGreaterThanOrEqual(mid.y + (card.h / 2) * o.behind - 0.5);
    }
  });
  it("lands on the card as it is by then, when Oo changed hats and it grew", () => {
    const screen = { w: 393, h: 852 };
    openTroolies();
    cardGrew(33);
    expect(wayOut(screen).card).toBeNull();
    cameFrom({ card: { x: 32, y: 600, w: 329, h: 158 }, name: { y: 622, size: 43.7 } });
    titleAt({ y: 118, size: 52 });
    const before = wayOut(screen);
    cardGrew(33);
    const after = wayOut(screen);
    expect(after.card).toEqual({ x: 32, y: 600, w: 329, h: 191 });
    expect(after.y - before.y).toBeCloseTo(33, 6);
    titleAt(null);
    closeTroolies(false);
    expect(wayOut(screen).card).toBeNull();
  });
  it("goes off into the distance when there's no card to go back into, or you leave from a flight", () => {
    const screen = { w: 375, h: 667 };
    const came = { card: { x: 30, y: 500, w: 315, h: 150 }, name: { y: 520, size: 41 } };
    for (const way of [wayOut(screen, null, { y: 90, size: 49 }), wayOut(screen, came, null)]) {
      expect(way).toMatchObject({ k: FLY.away, x: 0, y: 0, card: null, at: { x: 187.5, y: 333.5 } });
      expect(outAt(way, 1)).toMatchObject({ top: 0, bottom: 0, side: 0, opacity: 0 });
    }
    // A screen far wider than the card is cut on its sides too.
    const wide = wayOut({ w: 1280, h: 800 }, { card: { x: 448, y: 300, w: 384, h: 158 }, name: { y: 320, size: 46 } }, { y: 90, size: 56 });
    expect(outAt(wide, 1).side).toBeGreaterThan(300);
  });
  it("has the app rush past before the game shows", () => {
    expect([appOpacity(0), appOpacity(1)]).toEqual([1, 0]);
    expect([gameOpacity(0), gameOpacity(1)]).toEqual([0, 1]);
    expect(appScale(0)).toBe(1);
    expect(appScale(0.5)).toBeGreaterThan(1);
    expect(appOpacity(0.5)).toBe(0);
  });
});

describe("the real pictures", () => {
  const shapes = [PHOTO.upright, 1, 1.5, 1.91, PHOTO.wide];
  it("fits on the page by itself, on its paper, whatever its shape", () => {
    for (const f of [{ w: 375, h: 667, top: 20, bottom: 0 }, { w: 393, h: 852, top: 59, bottom: 34 }, { w: 1024, h: 1366, top: 24, bottom: 20 }]) {
      const l = layoutFor(f);
      for (const ratio of shapes) {
        const size = printSize(l, ratio);
        expect(size.w).toBeLessThanOrEqual(l.cw - 2 * PRINT.side + 0.01);
        expect(size.h).toBeLessThan(l.h * 0.66);
      }
    }
  });
  it("over a story, takes the room the words leave, up to its best size", () => {
    const at = { small: false, open: false };
    for (const ratio of [null, ...shapes]) {
      const { h: best, short } = shotHeight(354, ratio, 1000, 110, at);
      expect(short).toBe(false);
      // Never a thin strip, and never most of the page.
      expect(best).toBeGreaterThan(200);
      expect(best).toBeLessThan(320);
      // At most about a quarter of a photo's width is cut off, and that's only because the punch line lies over its foot.
      if (ratio) expect(354 / best).toBeGreaterThan(Math.min(ratio * 0.7, 1.1));
      expect(shotHeight(354, ratio, 195, 110, at)).toEqual({ h: 195, short: false });
    }
  });
  it("keeps a strip clear of words, and says when the words have to give way for it", () => {
    for (const small of [true, false]) {
      const least = 120 + (small ? SHOT.clearSmall : SHOT.clear);
      expect(shotHeight(336, 1.91, least - 1, 120, { small, open: false })).toEqual({ h: least, short: true });
      expect(shotHeight(336, 1.91, least, 120, { small, open: false })).toEqual({ h: least, short: false });
      // With more folded out, it makes room; but the shade over the punch line always fits on it.
      expect(shotHeight(336, 1.91, 0, 120, { small, open: true }).h).toBe(120 + SHOT.open);
    }
    expect(SHOT.open).toBeGreaterThanOrEqual(SHOT.fade);
  });

  it("asks for a page's picture once, keeps only one worth printing, and tries again after losing the server", async () => {
    const asked: string[] = [];
    const find = async (page: string) => {
      asked.push(page);
      if (page === "gone" && asked.filter((p) => p === "gone").length === 1) throw new Error("not reachable");
      return page === "none" ? null : `${page}.jpg`;
    };
    const measure = async (uri: string) => (uri === "scrap.jpg" ? { width: 120, height: 80 } : { width: 1200, height: uri === "tall.jpg" ? 4000 : 630 });
    let told = 0;
    const stop = onPhoto(() => told++);
    await Promise.all(["wide", "wide", "none", "scrap", "tall", "gone"].map((p) => wantPhoto(p, find, measure)));
    await wantPhoto("wide", find, measure);
    await wantPhoto("none", find, measure);
    expect(asked.filter((p) => p === "wide")).toHaveLength(1);
    expect(asked.filter((p) => p === "none")).toHaveLength(1);
    expect(photoOf("wide")).toEqual({ uri: "wide.jpg", ratio: 1200 / 630 });
    expect(photoOf("tall")!.ratio).toBe(PHOTO.upright);
    expect([photoOf("none"), photoOf("scrap"), photoOf("gone"), photoOf("never asked")]).toEqual([null, null, null, null]);
    expect(told).toBe(2);
    await wantPhoto("gone", find, measure);
    expect(photoOf("gone")).not.toBeNull();
    stop();
  });
});
