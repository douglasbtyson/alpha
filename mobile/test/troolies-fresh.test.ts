import { describe, expect, it } from "vitest";
import { cleanWeek, demoWeek, TOPICS, TRICKS, TROOLIES_LIMITS } from "../../src/analysis/troolies";
import { storyOf, withKinds } from "../src/lib/troolies/deck";
import { AHEAD, comingUp, dailyFlight, FIRST_DAY, freeFlight } from "../src/lib/troolies/flight";
import { NO_FRESH, parseFresh, sameStory, untold, withFresh, wordsOf } from "../src/lib/troolies/fresh";
import { startRun } from "../src/lib/troolies/game";
import { EMPTY, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import { curly, unstranded } from "../src/lib/troolies/quotes";
import { TOPIC_IDS, TRICK_IDS } from "../src/lib/troolies/tricks";
import type { Claim, Deck, Trio } from "../src/lib/troolies/types";

const source = { name: "NASA", url: "https://www.nasa.gov/a" };
const bare = (id: string, over: object = {}) => ({ id, emoji: "🦝", topic: "nature", level: 2, punch: "P.", story: "S.", source, say: `Statement ${id}.`, troo: true, ...over });
const trio = (id: string, over: object = {}) => ({ ...bare(id), title: `Trio ${id}`, says: [{ text: "One." }, { text: "Two.", lie: true }, { text: "Three." }], trick: "old", ...over });
const EMPTY_DECK: Deck = { claims: [], trios: [], warps: [], guesses: [], eggs: [], bosses: [] };

describe("Troolies' stories from the server", () => {
  it("takes every round as the server sends it", () => {
    const week = demoWeek("2026-12-24");
    const got = parseFresh(JSON.parse(JSON.stringify(week)));
    expect(got.claims.map((c) => [c.say, c.troo])).toEqual(week.claims.map((c) => [curly(c.say), c.troo]));
    expect(got.trios[0]!.says).toEqual(week.trios[0]!.says);
    expect([...got.claims, ...got.trios].every((s) => s.fresh)).toBe(true);
    // The two sides name the same tricks and topics, and the server's longest lines fit the app's.
    expect([...TRICKS].sort()).toEqual([...TRICK_IDS].sort());
    expect([...TOPICS].sort()).toEqual([...TOPIC_IDS].sort());
    const long = (n: number) => "a".repeat(n);
    const longest = cleanWeek(
      {
        claims: [{ say: long(TROOLIES_LIMITS.say), troo: false, trick: "old", punch: long(TROOLIES_LIMITS.punch), story: long(TROOLIES_LIMITS.story), emoji: "👩‍🚀", topic: "space", level: 3, source_name: long(TROOLIES_LIMITS.sourceName), source_url: source.url }],
        trios: [
          {
            title: long(TROOLIES_LIMITS.title),
            setup: long(TROOLIES_LIMITS.setup),
            statements: [0, 1, 2].map((i) => ({ text: long(TROOLIES_LIMITS.text), lie: i === 1, note: long(TROOLIES_LIMITS.note) })),
            trick: "ai",
            punch: "P.",
            story: "S.",
            emoji: "🇯🇵",
            topic: "culture",
            level: 1,
            source_name: "NASA",
            source_url: source.url,
          },
        ],
      },
      { has: () => true },
      "2026-12-24",
    );
    const read = parseFresh(longest);
    expect(read.claims).toHaveLength(1);
    expect(read.trios).toHaveLength(1);
    expect(read.trios[0]!.says.map((s) => s.note?.length)).toEqual([TROOLIES_LIMITS.note, undefined, TROOLIES_LIMITS.note]);
    expect(read.trios[0]!.setup).toHaveLength(TROOLIES_LIMITS.setup);
  });

  it("hears when a lie was the writer's own, and never says so of a true one", () => {
    const got = parseFresh({ claims: [bare("a", { troo: false, trick: "madeup", ours: true }), bare("b", { ours: true }), bare("c", { troo: false, trick: "old" })], trios: [trio("d", { ours: true }), trio("e")] });
    expect([...got.claims, ...got.trios].map((s) => s.ours)).toEqual([true, undefined, undefined, true, undefined]);
  });

  it("hears what stands around a story's emoji on its answer, three at most, and does without when there's only one", () => {
    const props = (raw: unknown) => parseFresh({ claims: [bare("a", { props: raw })] }).claims[0]!.props;
    expect(demoWeek("2026-12-24").claims.map((c) => c.props)).toEqual(parseFresh(demoWeek("2026-12-24")).claims.map((c) => c.props));
    expect(props(["🍾", "🚽", "💤", "🎂"])).toEqual(["🍾", "🚽", "💤"]);
    expect(props(["🍾", 4, null, "🚽"])).toEqual(["🍾", "🚽"]);
    for (const none of [["🍾"], [], "🍾", undefined, { 0: "🍾" }]) expect(props(none)).toBeUndefined();
  });

  it("sets its lines with a typesetter's quotes", () => {
    expect(curly(`"Wait," she said, "that's the '80s one."`)).toBe("“Wait,” she said, “that’s the ’80s one.”");
    expect(curly(`He called it "the 'good' one" (it's "fine").`)).toBe("He called it “the ‘good’ one” (it’s “fine”).");
    expect(curly("Gotta map 'em all.")).toBe("Gotta map ’em all.");
    expect(curly(curly(`"Don't."`))).toBe("“Don’t.”");
    expect(parseFresh({ claims: [bare("a", { say: `It's "real."` })] }).claims[0]!.say).toBe("It’s “real.”");
  });

  it("keeps the last word of a line beside the one before it, so it never stands alone", () => {
    const nbsp = "\u00a0";
    expect(unstranded("Final score: birds 1, army 0.")).toBe(`Final score: birds 1, army${nbsp}0.`);
    expect(unstranded("Hippo ivory, yes. Wood, no.")).toBe(`Hippo ivory, yes. Wood,${nbsp}no.`);
    // Two long words would leave a hole in the line above them.
    expect(unstranded("The chef himself never took responsibility afterward.")).toBe("The chef himself never took responsibility afterward.");
    expect(unstranded("Louvre.")).toBe("Louvre.");
    expect(unstranded("")).toBe("");
  });

  it("leaves out anything that isn't a whole story, and shrugs off nonsense", () => {
    const d = {
      claims: [bare("a"), bare("b", { troo: "yes" }), bare("c", { source: { name: "X", url: "http://plain.example" } }), bare("d", { topic: "gossip" }), bare("e", { say: "x".repeat(200) }), null, 7],
      trios: [trio("f"), trio("g", { says: [{ text: "One." }, { text: "Two." }, { text: "Three." }] }), trio("h", { says: "three" })],
    };
    const got = parseFresh(d);
    expect(got.claims.map((c) => c.id)).toEqual(["a"]);
    expect(got.trios.map((t) => t.id)).toEqual(["f"]);
    // A true statement has no trick; a trio whose trick isn't known gets one.
    expect(parseFresh({ claims: [bare("a", { trick: "old" })] }).claims[0]!.trick).toBeUndefined();
    expect(parseFresh({ trios: [trio("f", { trick: "magic" })] }).trios[0]!.trick).toBe("madeup");
    for (const junk of [null, undefined, "x", 3, [], { claims: "x", trios: 4 }]) expect(parseFresh(junk)).toEqual({ claims: [], trios: [] });
  });

  it("puts them with the built-in ones, along with the ones you uncovered in earlier weeks", () => {
    const deck = withKinds({ claims: [bare("a"), bare("b")], trios: [], warps: [], bosses: [] } as never);
    const fresh = parseFresh({ claims: [bare("b", { say: "Not that one again." }), bare("n1")], trios: [trio("n2")] });
    const old = parseFresh({ claims: [bare("n1"), bare("o1")], trios: [trio("o2")] });
    const all = withFresh(deck, fresh, [...old.claims, ...old.trios]);
    expect(all.claims.map((c) => c.id)).toEqual(["a", "b", "n1", "o1"]);
    expect(all.trios.map((t) => t.id)).toEqual(["n2", "o2"]);
    // Only this week's say they are.
    expect(all.claims.filter((c) => c.fresh).map((c) => c.id)).toEqual(["n1"]);
    expect(all.trios.filter((t) => t.fresh).map((t) => t.id)).toEqual(["n2"]);
    expect(withFresh(EMPTY_DECK, { claims: [], trios: [] })).toEqual(EMPTY_DECK);
  });

  it("knows a story the game already tells, whatever its words", () => {
    const [mine] = parseFresh({ claims: [bare("a", { say: "A raccoon broke into a liquor store in Virginia and passed out in the bathroom.", story: "Officers found him by the toilet." })] }).claims as [Claim];
    const [again] = parseFresh({ claims: [bare("b", { say: "A raccoon was found passed out in the bathroom of a Virginia liquor store." })] }).claims as [Claim];
    const [other] = parseFresh({ claims: [bare("c", { say: "A raccoon rode on the back of a garbage truck through Virginia." })] }).claims as [Claim];
    expect(sameStory(again, mine)).toBe(true);
    expect(sameStory(other, mine)).toBe(false);
    const deck = { ...EMPTY_DECK, claims: [mine] };
    expect(untold(deck, { claims: [again, other], trios: [] }).claims.map((c) => c.id)).toEqual(["c"]);
    expect([...wordsOf("The crocodiles' 2 crocodile's teeth were 1,000 years old")]).toEqual(expect.arrayContaining(["crocodile", "teeth"]));
  });

  const many = (n: number, make: (i: number) => object) => Array.from({ length: n }, (_, i) => make(i));
  const deck = withKinds({
    claims: many(60, (i) => bare(`c${i}`, { troo: i % 2 === 0, ...(i >= 50 ? { fib: { say: "One [a] and [b|c] and [d]." } } : {}) })),
    trios: many(20, (i) => trio(`t${i}`)),
    warps: many(12, (i) => ({ ...bare(`w${i}`), year: 1990, from: 1950, to: 2026 })),
    guesses: many(12, (i) => ({ ...bare(`g${i}`), n: 300, unit: "things", from: 1, to: 10_000 })),
    bosses: many(12, (i) => ({ ...bare(`b${i}`), title: "B", intro: "I.", steps: many(3, () => ({ ask: "?", options: ["x", "y"], right: 1, because: "z" })) })),
  } as never);
  const fresh = parseFresh({ claims: many(5, (i) => bare(`n${i}`, { troo: i % 2 === 0 })), trios: many(2, (i) => trio(`m${i}`)) });
  const news = (day: string, met = {}) => dailyFlight(deck, day, fresh, met).filter((s): s is Claim | Trio => (s as Claim).fresh === true).map((s) => s.id);

  it("opens a day's flight with the week's newest, at most two statements and one trio", () => {
    expect(news(FIRST_DAY)).toEqual(["n0", "m0", "n1"]);
  });

  it("never brings back news you've had, and doesn't change the flight while you're on it", () => {
    const had = (day: string, ...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { n: 1, ok: 1, last: day }]));
    expect(news("2026-12-25", had("2026-12-25", "n0", "m0"))).toEqual(["m0", "n0", "n1"]);
    expect(news("2026-12-26", had("2026-12-25", "n0", "n1", "m0"))).toEqual(["n2", "m1", "n3"]);
    expect(news("2026-12-28", had("2026-12-27", "n0", "n1", "n2", "n3", "n4", "m0", "m1"))).toEqual([]);
    expect(dailyFlight(deck, "2026-12-28", fresh, had("2026-12-27", "n0", "n1", "n2", "n3", "n4", "m0", "m1"))).toHaveLength(8);
  });

  it("keeps the week's stories with a flight left partway, to fly on to once their week is over", () => {
    const run = { ...startRun("free", "2026-12-25", dailyFlight(deck, "2026-12-25", fresh)), at: 1, marks: [{ id: "n0", kind: "claim" as const, ok: true, points: 100 }] };
    const p = readProgress(JSON.stringify(withOpen(EMPTY, run)));
    expect(p.kept.map((s) => s.id).sort()).toEqual(["m0", "n0", "n1"]);
    const later = withFresh(deck, NO_FRESH, p.kept);
    const back = resumed(p, "free", "2027-01-20", (id) => storyOf(later, id));
    expect(back?.stops.map((s) => s.id)).toEqual(run.stops.map((s) => s.id));
    // Kept once each, however often it's kept; and with none of them on board, nothing is.
    expect(withOpen(p, run).kept).toBe(p.kept);
    expect(withOpen(EMPTY, { ...run, stops: dailyFlight(deck, "2026-12-25") }).kept).toBe(EMPTY.kept);
  });

  it("keeps free flights clear of the week of flights ahead", () => {
    const soon = comingUp(deck, "2027-01-04");
    for (const s of dailyFlight(deck, "2027-01-10")) expect(soon.get(s.id)).toBeLessThan(AHEAD);
    for (let i = 0; i < 10; i++) for (const s of freeFlight(deck, { met: {}, month: 1, rand: Math.random, soon })) expect(soon.get(s.id) ?? AHEAD).toBeGreaterThanOrEqual(AHEAD);
  });
});
