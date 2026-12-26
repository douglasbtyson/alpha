import { describe, expect, it } from "vitest";
import { cleanWeek, demoWeek, TOPICS, TRICKS, TROOLIES_LIMITS } from "../../src/analysis/troolies";
import { seeded } from "../src/lib/stars";
import { secondRound, storyOf, withKinds } from "../src/lib/troolies/deck";
import { AHEAD, comingUp, dailyFlight, dayOf, FIRST_DAY, freeFlight, steered, type Met } from "../src/lib/troolies/flight";
import { anyFresh, NO_FRESH, parseFresh, sameStory, untold, withFresh, wordsOf } from "../src/lib/troolies/fresh";
import { startRun } from "../src/lib/troolies/game";
import { EMPTY, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import { curly, quoted, unstranded } from "../src/lib/troolies/quotes";
import { TOPIC_IDS, TRICK_IDS } from "../src/lib/troolies/tricks";
import type { Claim, Deck, Trio } from "../src/lib/troolies/types";

const source = { name: "NASA", url: "https://www.nasa.gov/a" };
const bare = (id: string, over: object = {}) => ({ id, emoji: "🦝", topic: "nature", level: 2, punch: "P.", story: "S.", source, say: `Statement ${id}.`, troo: true, ...over });
const trio = (id: string, over: object = {}) => ({ ...bare(id), title: `Trio ${id}`, says: [{ text: "One." }, { text: "Two.", lie: true }, { text: "Three." }], trick: "old", ...over });
const asks = [0, 1, 0].map((right, i) => ({ ask: `Question ${i}?`, options: ["This", "That"], right, because: "Why." }));
const big = (id: string, over: object = {}) => ({ ...bare(id), title: `Big One ${id}`, intro: `The story of ${id}.`, steps: asks, ...over });
const EMPTY_DECK: Deck = { claims: [], trios: [], warps: [], guesses: [], eggs: [], bosses: [] };

describe("Troolies' stories from the server", () => {
  it("takes every round as the server sends it", () => {
    const week = demoWeek("2026-12-24");
    const got = parseFresh(JSON.parse(JSON.stringify(week)));
    expect(got.claims.map((c) => [c.say, c.troo])).toEqual(week.claims.map((c) => [curly(c.say), c.troo]));
    expect(got.trios[0]!.says).toEqual(week.trios[0]!.says);
    expect(got.bosses[0]!.steps).toEqual(week.bosses[0]!.steps.map((q) => ({ ...q, ask: curly(q.ask), options: q.options.map(curly), because: curly(q.because) })));
    expect([...got.claims, ...got.trios, ...got.bosses].every((s) => s.fresh)).toBe(true);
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
        big_one: {
          title: long(TROOLIES_LIMITS.title - 1) + "b",
          intro: long(TROOLIES_LIMITS.intro),
          questions: [0, 1, 2].map((i) => ({ ask: long(TROOLIES_LIMITS.ask), right: `${long(9)} ${long(9)} ${long(9)} 1${i}`, wrong: ["2", "3"].map((n) => `${long(9)} ${long(9)} ${long(9)} ${n.repeat(TROOLIES_LIMITS.option - 30)}`), because: long(TROOLIES_LIMITS.because) })),
          punch: long(TROOLIES_LIMITS.punch),
          story: long(TROOLIES_LIMITS.bossStory),
          emoji: "🛰️",
          topic: "space",
          source_name: "NASA",
          source_url: source.url,
        },
      },
      { has: () => true },
      "2026-12-24",
    );
    expect(longest.bosses).toHaveLength(1);
    expect(longest.bosses[0]!.steps.map((q) => q.options.length)).toEqual([3, 3, 3]);
    const read = parseFresh(longest);
    expect(read.claims).toHaveLength(1);
    expect(read.trios).toHaveLength(1);
    expect(read.trios[0]!.says.map((s) => s.note?.length)).toEqual([TROOLIES_LIMITS.note, undefined, TROOLIES_LIMITS.note]);
    expect(read.trios[0]!.setup).toHaveLength(TROOLIES_LIMITS.setup);
    expect(read.bosses).toHaveLength(1);
    expect(read.bosses[0]!.steps[0]!.options.map((o) => o.length)).toContain(TROOLIES_LIMITS.option);
  });

  it("takes a Big One only when it's whole, and knows what day it was found", () => {
    const got = (over: object) => parseFresh({ bosses: [big("x", over)] }).bosses;
    expect(got({ added_at: "2026-12-28T17:00:00Z" })[0]).toMatchObject({ kind: "boss", title: "Big One x", found: dayOf(new Date("2026-12-28T17:00:00Z")), dare: { at: 0, ask: "The story of x. Question 0?" }, fresh: true });
    // (Kept on the iPhone, it has the day itself.)
    expect(got({ found: "2026-12-28" })[0]!.found).toBe("2026-12-28");
    expect(got({ added_at: "one day" })[0]).toBeDefined();
    expect(got({ added_at: "one day" })[0]!.found).toBeUndefined();
    const step = asks[0]!;
    for (const steps of [asks.slice(1), [...asks, step], [step, step, { ...step, right: 2 }], [step, step, { ...step, options: ["One"] }], [step, step, { ...step, options: ["One", "Two", "Three", "Four"] }], [step, step, { ...step, options: ["One", "Two", 3] }], [step, step, { ...step, because: "" }], [step, step, null], "three"]) expect(got({ steps }), JSON.stringify(steps)).toEqual([]);
    for (const over of [{ title: null }, { intro: "x".repeat(200) }, { source: null }]) expect(got(over)).toEqual([]);
    // Three answers do as well as two, and then the right one can be the third.
    const three = { ...step, options: ["One", "Two", "Three"], right: 2 };
    expect(got({ steps: [three, step, three] })[0]!.steps).toEqual([three, step, three]);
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

  it("puts single quotes inside double ones", () => {
    expect(quoted("“You can’t lick a badger twice” is an old English proverb.")).toBe("“‘You can’t lick a badger twice’ is an old English proverb.”");
    expect(quoted("It’s a real place.")).toBe("“It’s a real place.”");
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
    // A short last sentence stays whole, and a small number with what it counts.
    expect(unstranded("So long, star.")).toBe(`So${nbsp}long,${nbsp}star.`);
    expect(unstranded("It’s a lie. So long, star.")).toBe(`It’s a lie. So${nbsp}long,${nbsp}star.`);
    expect(unstranded("Only 2 years off the mark.")).toBe(`Only 2${nbsp}years off the${nbsp}mark.`);
    expect(unstranded("In 1987 he lost $1,000 and his favorite hat.")).toBe(`In 1987 he lost $1,000 and his favorite${nbsp}hat.`);
    // A name with its "Mr.", which ends no sentence.
    expect(unstranded("The 57 on Heinz ketchup is just a number Mr. Heinz liked.")).toContain(`Mr.${nbsp}Heinz`);
    expect(unstranded("No. There’s no such key.")).toBe(`No. There’s no such${nbsp}key.`);
    // A large number with its "million", and a month with its day.
    expect(unstranded("The $12.1 million toilet sold in 2025.")).toContain(`$12.1${nbsp}million toilet`);
    expect(unstranded("They all signed the Declaration of Independence on July 4, 1776.")).toMatch(new RegExp(`July${nbsp}4,${nbsp}1776\\.$`));
    expect(unstranded("In April 2026 it changed chords, in May they left.")).toContain("April 2026 it");
    // Nor does a line end in half of a short hyphenated word; a long one may be split.
    const hold = "\u2060";
    expect(unstranded("One wrong number, 70-odd Christmases.")).toBe(`One wrong number, 70-${hold}odd Christmases.`);
    expect(unstranded("“Wi-Fi” isn’t short for a single thing.")).toContain(`“Wi-${hold}Fi”`);
    expect(unstranded("A 5-year-old smashed a man’s LEGO.")).toContain(`5-${hold}year-${hold}old`);
    expect(unstranded("The elephants were stone-cold sober.")).toContain("stone-cold");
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
    for (const junk of [null, undefined, "x", 3, [], { claims: "x", trios: 4 }]) expect(parseFresh(junk)).toEqual(NO_FRESH);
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
    expect(withFresh(EMPTY_DECK, NO_FRESH)).toEqual(EMPTY_DECK);
  });

  it("knows a story the game already tells, whatever its words", () => {
    const [mine] = parseFresh({ claims: [bare("a", { say: "A raccoon broke into a liquor store in Virginia and passed out in the bathroom.", story: "Officers found him by the toilet." })] }).claims as [Claim];
    const [again] = parseFresh({ claims: [bare("b", { say: "A raccoon was found passed out in the bathroom of a Virginia liquor store." })] }).claims as [Claim];
    const [other] = parseFresh({ claims: [bare("c", { say: "A raccoon rode on the back of a garbage truck through Virginia." })] }).claims as [Claim];
    expect(sameStory(again, mine)).toBe(true);
    expect(sameStory(other, mine)).toBe(false);
    const deck = { ...EMPTY_DECK, claims: [mine] };
    expect(untold(deck, { ...NO_FRESH, claims: [again, other] }).claims.map((c) => c.id)).toEqual(["c"]);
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
    expect(news(FIRST_DAY)).toEqual(["n0", "n1", "m0"]);
  });

  it("never brings back news you've had, not even earlier the same day", () => {
    const had = (day: string, ...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { n: 1, ok: 1, last: day }]));
    expect(news("2026-12-25", had("2026-12-25", "n0", "m0"))).toEqual(["m1", "n1", "n2"]);
    expect(news("2026-12-26", had("2026-12-25", "n0", "n1", "m0"))).toEqual(["n2", "m1", "n3"]);
    expect(news("2026-12-28", had("2026-12-27", "n0", "n1", "n2", "n3", "n4", "m0", "m1"))).toEqual([]);
    expect(dailyFlight(deck, "2026-12-28", fresh, had("2026-12-27", "n0", "n1", "n2", "n3", "n4", "m0", "m1"))).toHaveLength(8);
  });

  it("ends a day's flight on a Big One from the week's news, from the day after it was found, each of them once", () => {
    const { bosses } = parseFresh({ bosses: [big("k1", { found: "2026-12-28" }), big("k0", { found: "2026-12-26" })] });
    const end = (day: string, met: Record<string, Met> = {}) => dailyFlight(deck, day, { ...NO_FRESH, bosses }, met).at(-1)!;
    const had = (id: string, last: string) => ({ [id]: { n: 1, ok: 1, last } });
    const own = (day: string, met: Record<string, Met> = {}) => dailyFlight(deck, day, null, met).at(-1)!;
    // The day it's found keeps the Big One that day began with; the next one has it.
    expect(end("2026-12-26")).toEqual(own("2026-12-26"));
    expect(end("2026-12-27")).toMatchObject({ id: "k0", fresh: true });
    expect(end("2026-12-28", had("k0", "2026-12-27"))).toEqual(own("2026-12-28", had("k0", "2026-12-27")));
    expect(end("2026-12-29", { ...had("k0", "2026-12-27"), ...had("k1", "2026-12-29") }).id).toMatch(/^b/);
    expect(end("2026-12-30", { ...had("k0", "2026-12-27"), ...had("k1", "2026-12-29") }).id).toMatch(/^b/);
    // With two of them waiting, the newest goes first.
    expect([end("2026-12-30"), end("2026-12-31", had("k1", "2026-12-30"))].map((s) => s.id)).toEqual(["k1", "k0"]);
    // Thor's Day has two Big Ones: the news is the last of them, and nothing else changes.
    const thor = dailyFlight(deck, "2026-12-31", { ...NO_FRESH, bosses });
    expect(thor.map((s) => (s.id === "k1" ? "news" : s.id))).toEqual(dailyFlight(deck, "2026-12-31").map((s, i, all) => (i === all.length - 1 ? "news" : s.id)));
    expect(thor.filter((s) => s.kind === "boss")).toHaveLength(2);
  });

  it("flies a Big One from the news once, with no second round, and then has it shine in your sky", () => {
    const { bosses } = parseFresh({ bosses: [big("k0")] });
    const twoRounds = { ...deck, bosses: deck.bosses.map((s) => ({ ...s, again: { intro: "J.", steps: s.steps, punch: "Q.", story: "T." } })) };
    const all = withFresh(twoRounds, NO_FRESH, readProgress(JSON.stringify({ ...EMPTY, kept: bosses })).kept);
    const [news] = all.bosses.slice(-1);
    expect(news).toMatchObject({ id: "k0", title: "Big One k0" });
    expect(news!.fresh).toBeUndefined();
    expect(secondRound(news!)).toBe(news);
    // Every Big One met: the others come around again, but not that one, wherever you fly.
    const met = Object.fromEntries(all.bosses.map((s, i) => [s.id, { n: 1, ok: 1, last: s.id === "k0" ? "2026-12-25" : `2027-01-${String(10 + i)}` }]));
    for (let seed = 0; seed < 30; seed++) {
      const how = { met, month: 1, rand: seeded(seed), today: "2027-02-20" };
      const stops = freeFlight(all, how);
      expect(stops.at(-1)).toMatchObject({ kind: "boss", intro: "J." });
      expect(steered(stops, all, "nature", how).map((s) => s.id)).not.toContain("k0");
    }
    // Still hidden, it can be flown to like any other story.
    const how = { met: {}, month: 1, rand: seeded(4) };
    expect(freeFlight(all, { ...how, hidden: news }).at(-1)!.id).toBe("k0");
  });

  it("leaves a statement or a trio out when the week's Big One tells its story", () => {
    const wolf = { title: "The great wolf hunt", intro: "In April 2026, a young wolf slipped out of a zoo in South Korea, and a whole city went looking for him." };
    const week = parseFresh({ claims: [bare("w", { say: "A young wolf slipped out of a zoo in South Korea." }), bare("x", { say: "A raccoon rode a garbage truck through Virginia." })], bosses: [big("k", wolf)] });
    const left = untold(EMPTY_DECK, week);
    expect(left.claims.map((c) => c.id)).toEqual(["x"]);
    expect(left.bosses).toEqual(week.bosses);
    // And a Big One the game already tells doesn't come again.
    expect(untold({ ...EMPTY_DECK, bosses: week.bosses }, week)).toMatchObject({ bosses: [], claims: [{ id: "x" }] });
    expect([anyFresh(NO_FRESH), anyFresh({ ...NO_FRESH, bosses: week.bosses })]).toEqual([false, true]);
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
