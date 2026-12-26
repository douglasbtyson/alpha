import { describe, expect, it } from "vitest";
import { BUILT_IN, flipped, secondRound, storiesOf } from "../src/lib/troolies/deck";
import { ROUTES, planetOf } from "../src/lib/troolies/days";
import { EGGS_FROM, FIRST_DAY, FIRST_FLIGHT, dailyFlight, firstFlight, gently, known, type Met } from "../src/lib/troolies/flight";
import { canRush } from "../src/lib/troolies/game";
import { lineWidth } from "../src/lib/troolies/layout";
import { TOPIC_IDS, TRICK_IDS } from "../src/lib/troolies/tricks";
import type { Claim, Story } from "../src/lib/troolies/types";

/** Every line of a story that's read on screen, with the most letters it has room for (docs/troolies.md). */
function lines(s: Story): [string, string, number][] {
  const all: [string, string, number][] = [["punch", s.punch, 48], ["story", s.story, s.kind === "boss" ? 260 : 170], ["source", s.source.name, 32]];
  if (s.kind === "claim" || s.kind === "warp" || s.kind === "guess") all.push(["say", s.say, 90]);
  else if (s.kind === "trio" || s.kind === "boss") all.push(["title", s.title, 30]);
  else if (s.kind === "eggs") all.push(["name", s.first.name, 42], ["name", s.then.name, 42]);
  // (Told the other way around it's only ever in a Rush or on a later flight, and a Rush has room for 82.)
  if (s.kind === "claim" && s.flip) all.push(["flipped", s.flip.say, 82], ...(s.flip.punch === undefined ? [] : [["flipped punch", s.flip.punch, 48] as [string, string, number]]));
  if (s.kind === "trio" && s.setup !== undefined) all.push(["setup", s.setup, 44]);
  if (s.kind === "trio") s.says.forEach((x) => all.push(["statement", x.text, 72], ...(x.note === undefined ? [] : [["note", x.note, 60] as [string, string, number]]), ["by itself", x.alone ?? x.text, 82], ["its own joke", x.quip!, 48]));
  if (s.kind === "boss") {
    all.push(["intro", s.intro, 130], ["question for a friend", s.dare.ask, 150], ["all three", s.won!, 42]);
    for (const x of s.steps) all.push(["question", x.ask, 90], ...x.options.map((o): [string, string, number] => ["option", o, 34]), ["answer", x.because, 130]);
    if (!s.first) all.push(...lines(secondRound(s)).map(([what, t, most]): [string, string, number] => [`second round's ${what}`, t, most]));
  }
  return all;
}

const stories = storiesOf(BUILT_IN);
/** The Big Ones, as they're met first, and again. */
const ROUNDS = [BUILT_IN.bosses, BUILT_IN.bosses.map(secondRound)];
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Which stories break a rule, by name, so a failure says which one to fix. */
const broken = (bad: (s: Story) => unknown) => stories.filter((s) => bad(s)).map((s) => s.id);

describe("Troolies' built-in stories", () => {
  it("each has a name of its own, one emoji, a topic and a page to read", () => {
    expect(new Set(stories.map((s) => s.id)).size).toBe(stories.length);
    expect(broken((s) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id))).toEqual([]);
    const pictures = (t: string) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(t)].length;
    expect(broken((s) => pictures(s.emoji) !== 1 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s.emoji))).toEqual([]);
    expect(broken((s) => !TOPIC_IDS.includes(s.topic))).toEqual([]);
    // The scene its answer opens on: two or three more, each one emoji, none twice, and no flags (letters on some screens).
    expect(broken((s) => !s.props || s.props.length < 2 || s.props.length > 3 || new Set([s.emoji, ...s.props]).size !== s.props.length + 1)).toEqual([]);
    expect(broken((s) => s.props!.some((p) => pictures(p) !== 1 || !/\p{Extended_Pictographic}/u.test(p) || /\p{Regional_Indicator}/u.test(p)))).toEqual([]);
    expect(broken((s) => !/^https:\/\/[^\s]+\.[^\s]+/.test(s.source.url))).toEqual([]);
    expect(broken((s) => s.months && (!s.months.length || s.months.some((m) => m < 1 || m > 12)))).toEqual([]);
  });

  it("fits the screen", () => {
    const long = stories.flatMap((s) => lines(s).filter(([, t, most]) => [...t].length > most || !t.trim() || t !== t.trim()).map(([what, t]) => `${s.id} ${what}: ${t}`));
    expect(long).toEqual([]);
  });

  it("reads like troonooz: American spelling, typeset quotes, no long dashes, and none of the words the owner doesn't want", () => {
    const wrong = /\bviral|\bscoops?\b|debunk|[—–"']|\b(colour|favour|centre|metre|kilometre|grey|theatre|organis|realis|recognis|analyse)/i;
    expect(stories.flatMap((s) => lines(s).filter(([, t]) => wrong.test(t)).map(([what, t]) => `${s.id} ${what}: ${t}`))).toEqual([]);
    const odd = (t: string) => (t.match(/“/g) ?? []).length !== (t.match(/”/g) ?? []).length;
    expect(stories.flatMap((s) => lines(s).filter(([, t]) => odd(t)).map(([what, t]) => `${s.id} ${what}: ${t}`))).toEqual([]);
  });

  it("can be played: a trick on every lie, one lie in three, a year on the dial, a right answer to every question", () => {
    expect(BUILT_IN.claims.filter((s) => (s.troo ? s.trick !== undefined : !TRICK_IDS.includes(s.trick!)) || ![1, 2, 3].includes(s.level)).map((s) => s.id)).toEqual([]);
    expect(BUILT_IN.trios.filter((s) => s.says.length !== 3 || s.says.filter((x) => x.lie).length !== 1 || !TRICK_IDS.includes(s.trick) || ![1, 2, 3].includes(s.level)).map((s) => s.id)).toEqual([]);
    expect(BUILT_IN.warps.filter((s) => !(s.from < s.year && s.year < s.to) || s.to - s.from < 15 || s.to - s.from > 130 || s.to > 2026 || s.say.includes(String(s.year))).map((s) => s.id)).toEqual([]);
    // Where on its dial a year is says nothing: it's anywhere, as often near the middle as not. (It never used to be.)
    const places = BUILT_IN.warps.map((s) => (s.year - s.from) / (s.to - s.from));
    for (const fifth of [0, 1, 2, 3, 4]) {
      const share = places.filter((p) => Math.floor(p * 5) === fifth).length / places.length;
      expect(share, `fifth ${fifth + 1}`).toBeGreaterThan(0.1);
      expect(share, `fifth ${fifth + 1}`).toBeLessThan(0.3);
    }
    for (const s of BUILT_IN.bosses) {
      // What goes to a friend is one of its questions, and doesn't tell them the answer.
      const { options, right } = s.steps[s.dare.at];
      expect(s.dare.ask, s.id).toMatch(/\?$/);
      expect(s.dare.ask.toLowerCase(), s.id).not.toContain(options[right]!.toLowerCase());
    }
    expect(ROUNDS.flat().filter((s) => s.steps.length !== 3 || s.steps.some((x) => x.options.length !== 3 || new Set(x.options).size !== 3 || ![0, 1, 2].includes(x.right))).map((s) => s.id)).toEqual([]);
    expect(canRush(BUILT_IN)).toBe(true);
  });

  it("has another telling of every Troo or Lie, with the opposite answer, in words of its own", () => {
    expect(BUILT_IN.claims.filter((s) => !s.flip || s.flip.say === s.say || s.flip.punch === s.punch || s.flip.say === s.flip.punch).map((s) => s.id)).toEqual([]);
    for (const s of BUILT_IN.claims) {
      const other = flipped(s);
      const { trick: _none, ours: _nor, ...rest } = s;
      // A lie either way has how it fools people, or it's one of the game's own; a truth has neither.
      const how = !s.troo ? {} : s.flip!.trick ? { trick: s.flip!.trick } : { ours: true };
      expect({ ...other, say: "", punch: "" }).toEqual({ ...rest, say: "", punch: "", troo: !s.troo, sounds: s.flip!.sounds ?? s.sounds, ...how, flipped: s });
      expect(s.troo ? s.ours : s.flip!.trick, s.id).toBeUndefined();
      // The hunt puts a myth beside two truths that sound about as likely, so it needs to know how the myth sounds.
      expect(s.flip!.trick === undefined, s.id).toBe(s.flip!.sounds === undefined);
      // Flipped once is as far as it goes.
      expect(flipped(other)).toBe(other);
    }
  });

  it("tells what's behind the two true ones, and owns up to a lie it made up itself", () => {
    // The lie's own story is the punch line and the story, so a note on it would be told twice.
    expect(BUILT_IN.trios.filter((s) => s.says.some((x) => x.lie && x.note)).map((s) => s.id)).toEqual([]);
    // Pop a true one, and what's told first is the story behind that one: each of them has one.
    expect(BUILT_IN.trios.filter((s) => s.says.some((x) => !x.lie && !x.note)).map((s) => s.id)).toEqual([]);
    expect([...BUILT_IN.trios, ...BUILT_IN.claims].filter((s) => s.ours && s.trick === "scam").map((s) => s.id)).toEqual([]);
  });

  it("isn't won by going with how likely something sounds, nor by going against it", () => {
    // A player found that anything that sounded nuts was troo, and anything everybody knows was a lie: it won two days out of three.
    const against = BUILT_IN.claims.filter((s) => s.sounds! < 50 === s.troo).length / BUILT_IN.claims.length;
    expect(against).toBeGreaterThan(0.44);
    expect(against).toBeLessThan(0.56);
    // Among the oddest, the middling, and what everybody knows, too: another found that a saying they'd heard all their life was a lie nine times out of ten.
    const troo = (some: readonly Claim[]) => some.filter((s) => s.troo).length / some.length;
    for (const [from, to] of [[0, 40], [40, 70], [70, 101]] as const) {
      const some = BUILT_IN.claims.filter((s) => s.sounds! >= from && s.sounds! < to);
      expect(some.length, `sounds ${from} to ${to}`).toBeGreaterThan(30);
      expect(troo(some), `sounds ${from} to ${to}`).toBeGreaterThan(0.44);
      expect(troo(some), `sounds ${from} to ${to}`).toBeLessThan(0.56);
    }
  });

  it("doesn't put the answer in the same place every time", () => {
    const share = (n: number, of: number) => n / of;
    expect(share(BUILT_IN.claims.filter((s) => s.troo).length, BUILT_IN.claims.length)).toBeGreaterThan(0.4);
    expect(share(BUILT_IN.claims.filter((s) => s.troo).length, BUILT_IN.claims.length)).toBeLessThan(0.6);
    // Of The Big One's three: each as often as the others, and never all of a round's in one.
    for (const round of ROUNDS) {
      const right = round.flatMap((s) => s.steps.map((x) => x.right));
      for (const at of [0, 1, 2]) {
        expect(share(right.filter((x) => x === at).length, right.length), `answer ${at + 1}`).toBeGreaterThan(0.25);
        expect(share(right.filter((x) => x === at).length, right.length), `answer ${at + 1}`).toBeLessThan(0.42);
      }
      expect(round.filter((s) => new Set(s.steps.map((x) => x.right)).size < 2).map((s) => s.id)).toEqual([]);
    }
  });

  it.each(ROUNDS.map((bosses, i) => ({ round: i + 1, bosses })))("gives nothing away in how The Big One's answers look: their places or their lengths (round $round)", ({ bosses }) => {
    // The places of its three right ones, one after another, are hardly ever the same as another's.
    const ways = Object.values(Object.groupBy(bosses, (s) => s.steps.map((x) => x.right).join(""))).map((w) => w!.length);
    expect(Math.max(...ways)).toBeLessThanOrEqual(4);
    // The right one is the shortest, the longest, or in between, and none of them much more than its share.
    const longer = bosses.flatMap((s) => s.steps.map((x) => x.options.filter((o, i) => i !== x.right && lineWidth(o) < lineWidth(x.options[x.right]!)).length));
    for (const n of [0, 1, 2]) {
      expect(longer.filter((k) => k === n).length / longer.length, `longer than ${n}`).toBeGreaterThan(0.2);
      expect(longer.filter((k) => k === n).length / longer.length, `longer than ${n}`).toBeLessThan(0.45);
    }
    // And whatever is about as long as any of them has the widest place.
    expect(bosses.flatMap((s) => s.steps.filter((x) => lineWidth(x.options[0]) < 0.8 * Math.max(...x.options.map(lineWidth))).map((x) => `${s.id}: ${x.ask}`))).toEqual([]);
  });

  it("doesn't always have the true number in the middle, nor its wrong answers in two sentences", () => {
    const steps = ROUNDS.flat().flatMap((s) => s.steps);
    const number = (o: string) => Number(/\d[\d,.]*/.exec(o)![0].replace(/,/g, "")) * (/million/.test(o) ? 1e6 : 1);
    const numbers = steps.filter((x) => x.options.every((o) => /\d/.test(o)));
    const above = numbers.map((x) => x.options.filter((o) => number(o) < number(x.options[x.right]!)).length);
    for (const n of [0, 1, 2]) expect(above.filter((k) => k === n).length / above.length, `bigger than ${n}`).toBeLessThan(0.5);
    // ("Nothing. It was only a rumor": eight of nine like that were wrong ones once.)
    const two = steps.flatMap((x) => x.options.map((o, i) => ({ o, ok: i === x.right }))).filter(({ o }) => /[a-z’]\. [A-Z]/.test(o) && !o.startsWith("Mrs."));
    expect(two.filter((a) => a.ok).length / two.length).toBeGreaterThan(0.2);
  });

  it("asks nothing of The Big One that's yes or no, has no true answer that hedges, and ends no round on a price or a year", () => {
    const price = /^(\w+ )?(\$[\d,.]+( \w+)?|1\d{3}|20\d{2})$/;
    for (const s of ROUNDS.flat()) {
      for (const x of s.steps) {
        expect(x.options.filter((o) => /^(Yes\b|No$|No,)/.test(o)), `${s.id}: ${x.ask}`).toEqual([]);
        // (Careful is how the truth talks: whoever has noticed needs no story.)
        expect(x.options[x.right], s.id).not.toMatch(/\b(likely|probably|maybe|perhaps|might|proof|according)\b/i);
      }
      expect(s.steps[s.steps.length - 1]!.options.every((o) => price.test(o)), s.id).toBe(false);
    }
  });

  it("ends a Big One on something its three answers didn't say, in a few words", () => {
    const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").split(/[\s-]+/).filter(Boolean);
    const runs = (t: string) => words(t).map((_w, i, all) => all.slice(i, i + 4).join(" ")).slice(0, -3);
    for (const s of ROUNDS.flat()) {
      const said = new Set([s.intro, ...s.steps.flatMap((x) => [x.ask, x.options[x.right]!, x.because])].flatMap(runs));
      expect(runs(s.adds ?? s.story).filter((r) => said.has(r)), s.id).toEqual([]);
      if (s.adds === undefined) continue;
      expect(s.adds.length, s.adds).toBeLessThanOrEqual(170);
      expect(s.adds.length, s.adds).toBeLessThan(s.story.length);
      expect(s.adds, s.id).toMatch(/[.!?]”?$/);
    }
    // (The first round's isn't left on the second.)
    for (const s of BUILT_IN.bosses) expect(secondRound(s).adds, s.id).toBe(s.again?.adds);
  });

  it("has nothing in a Big One's second round word for word as it was in the first, nor its answers where they were", () => {
    for (const s of BUILT_IN.bosses) {
      const again = secondRound(s);
      expect(again.first, s.id).toBe(s);
      const said = (b: typeof s) => [b.intro, b.punch, b.story, ...b.steps.flatMap((x) => [x.ask, x.because])];
      expect(said(again).filter((t) => said(s).includes(t)), s.id).toEqual([]);
      expect(again.steps.map((x) => x.right).join(""), s.id).not.toBe(s.steps.map((x) => x.right).join(""));
    }
    // Every one has a line of its own for all three.
    expect(new Set(BUILT_IN.bosses.map((s) => s.won)).size).toBe(BUILT_IN.bosses.length);
  });
});

describe("the flights the built-in stories make", () => {
  // (As they are until you've flown a week. What a Chicken or Egg takes the place of is in troolies-eggs.test.ts.)
  const met: Record<string, Met> = {};
  const days = Array.from({ length: 24 }, (_, n) => {
    const day = addDays(FIRST_DAY, n);
    const f = known(dailyFlight(BUILT_IN, day, null, met), EGGS_FROM - 1);
    for (const s of f) met[s.id] = { n: 1, ok: 1, last: day };
    return f;
  });

  it("has every stop, every day", () => {
    // (A Smells Fishy has a Troo or Lie's seat, and Your Turn to Lie a Fix the Fib's.)
    days.forEach((f, n) => expect(f.map((s) => (s.kind === "fishy" ? "claim" : s.kind === "bend" ? "fib" : s.kind))).toEqual([...ROUTES[planetOf(addDays(FIRST_DAY, n)).id]]));
  });
  it("never tells a story twice in the first weeks, and never has two claims on one topic in a day", () => {
    const told = days.flat().map((s) => s.id);
    // A story for the season may come by again on the days around it, for whoever missed it.
    const again = told.filter((id, i) => told.indexOf(id) !== i && !stories.find((s) => s.id === id)?.months);
    expect(again).toEqual([]);
    const crowded = days.map((f, n) => ({ n, topics: f.filter((s): s is Claim => s.kind === "claim" && !s.months).map((s) => s.topic) })).filter(({ topics }) => new Set(topics).size < topics.length);
    expect(crowded).toEqual([]);
  });
  it("mixes true and untrue every day, and starts with the easiest", () => {
    for (const f of days) {
      const claims = f.filter((s): s is Claim => s.kind === "claim");
      // (With a Smells Fishy among them, which is about one that isn't, the two others may be alike.)
      if (!f.some((s) => s.kind === "fishy")) {
        expect(claims.filter((s) => s.troo).length).toBeGreaterThanOrEqual(1);
        expect(claims.filter((s) => !s.troo).length).toBeGreaterThanOrEqual(1);
      }
      expect(claims[0]!.level).toBeLessThanOrEqual(claims.at(-1)!.level);
    }
  });
  it("sets off with the same hand-picked stories for everyone, any day of the year", () => {
    const f = firstFlight(BUILT_IN);
    expect(f.map((s) => s.id)).toEqual([...FIRST_FLIGHT]);
    expect(f.map((s) => s.kind)).toEqual(["claim", "trio", "claim", "warp", "claim", "trio", "boss"]);
    expect(f.filter((s) => s.months)).toEqual([]);
    // Nothing more to simplify; and a claim that sounds right and is, one that sounds wrong and is, and then one nobody believes.
    expect(gently(f)).toEqual(f);
    const [a, b, c] = f.filter((s): s is Claim => s.kind === "claim");
    expect([a!.troo, b!.troo, c!.troo]).toEqual([true, false, true]);
    expect(a!.sounds!).toBeGreaterThan(50);
    expect(b!.sounds!).toBeLessThan(50);
    expect(c!.sounds!).toBeLessThan(20);
    // The day's own flight never brings one of them back the same week. (Oo may tell its own tale of the Big One, weeks later.)
    const met = Object.fromEntries(f.map((s) => [s.id, { n: 1, ok: 1, last: FIRST_DAY }]));
    for (let n = 1; n < 28; n++) expect(dailyFlight(BUILT_IN, addDays(FIRST_DAY, n), null, met).filter((s) => met[s.id] && s.kind !== "tale")).toEqual([]);
  });
  it("is all about the season on Christmas Eve", () => {
    const eve = days[0]!;
    const seasonal = (f: Story[]) => f.filter((s) => s.months?.includes(12)).map((s) => s.kind).sort();
    expect(seasonal(eve)).toEqual(["boss", "claim", "trio"]);
    expect(eve.at(-1)!.months).toEqual([12]);
    // Christmas Day has others, and whoever flew the day before gets a regular last stop: there's one boss for the season.
    const day = known(dailyFlight(BUILT_IN, "2026-12-25", null, Object.fromEntries(eve.map((s) => [s.id, { n: 1, ok: 1, last: "2026-12-24" }]))), 1);
    expect(seasonal(day)).toEqual(["claim", "trio", "warp"]);
    expect(day.some((s) => eve.includes(s))).toBe(false);
  });
});
