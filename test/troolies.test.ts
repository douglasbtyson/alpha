import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  agreedWeek,
  CHECK_SYSTEM,
  CHECK_TOOL,
  checkInstruction,
  checkParams,
  cleanWeek,
  demoWeek,
  findWeek,
  statementsOf,
  tidy,
  TROOLIES_LIMITS,
  TROOLIES_SYSTEM,
  TROOLIES_TOOL,
  weekId,
  weekParams,
} from "../src/analysis/troolies.js";
import { TROOLIES_KEPT, TrooliesKeeper } from "../src/server/troolies.js";
import { message, scripted, testConfig } from "./helpers.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const claim = (over: Record<string, unknown> = {}) => ({
  say: "A raccoon broke into a Virginia liquor store and passed out in the bathroom.",
  troo: true,
  trick: null,
  punch: "He slept it off. No charges.",
  story: "An animal control officer found him by the toilet. He sobered up at the shelter and went back to the woods.",
  emoji: "🦝",
  topic: "nature",
  level: 2,
  source_name: "AP News",
  source_url: "https://apnews.com/raccoon",
  ...over,
});
const lie = (over: Record<string, unknown> = {}) =>
  claim({
    say: "When an oarfish washes ashore, a big earthquake is on the way.",
    troo: false,
    trick: "madeup",
    punch: "336 sightings. 221 quakes. One maybe.",
    story: "Researchers in Japan compared decades of sightings with earthquakes and found no real link.",
    emoji: "🐟",
    level: 3,
    source_name: "Smithsonian",
    source_url: "https://www.smithsonianmag.com/oarfish",
    ...over,
  });
const trio = (over: Record<string, unknown> = {}) => ({
  title: "The runaway kangaroo",
  statements: [
    { text: "It got out of its pen on a farm in Ohio.", lie: false },
    { text: "It boarded a city bus by itself.", lie: true },
    { text: "Police caught it with a bag of apples.", lie: false },
  ],
  trick: "stretched",
  punch: "The bus is where the story got a lift.",
  story: "It hopped along a road for two hours. The bus was added by a joke account the next day.",
  emoji: "🦘",
  topic: "nature",
  level: 2,
  source_name: "NBC News",
  source_url: "https://www.nbcnews.com/kangaroo",
  ...over,
});

/** The pages these rounds rest on, as a search would bring them up. */
const PAGES = ["https://apnews.com/raccoon", "https://www.smithsonianmag.com/oarfish", "https://www.nbcnews.com/kangaroo"];
const ledger = { has: (url: string) => PAGES.includes(url) };
const searched = (query: string, ...urls: string[]) => [
  { type: "server_tool_use", id: "s1", name: "web_search", input: { query } },
  { type: "web_search_tool_result", tool_use_id: "s1", content: urls.map((url) => ({ type: "web_search_result", url, title: url, encrypted_content: "x", page_age: null })) },
];
const listed = (claims: unknown[], trios: unknown[] = []) => message([...searched("odd news this week", ...PAGES), { type: "tool_use", id: "t1", name: TROOLIES_TOOL, input: { claims, trios } }], "tool_use");
const verdicts = (...list: [verdict: string, fits?: boolean][]) =>
  message([...searched("raccoon liquor store"), { type: "tool_use", id: "t2", name: CHECK_TOOL, input: { verdicts: list.map(([verdict, fits = true], i) => ({ n: i + 1, verdict, because: "A page says so.", fits })) } }], "tool_use");

describe("Troolies' stories of the week", () => {
  it("asks for a week's rounds: a few searches, pages kept short, high effort, and nothing the game has had", () => {
    const p = weekParams(testConfig(), new Date("2026-12-24T12:00:00Z"), ["The runaway kangaroo"]);
    expect(p.model).toBe("claude-haiku-5-5");
    expect(p.output_config).toEqual({ effort: "high" });
    expect(p.thinking).toEqual({ type: "adaptive" });
    expect(p.tool_choice).toBeUndefined();
    const tools = p.tools as { name: string; max_uses?: number; max_content_tokens?: number }[];
    expect(tools.map((t) => t.name)).toEqual(["web_search", "web_fetch", TROOLIES_TOOL]);
    expect(tools[0]!.max_uses).toBe(TROOLIES_LIMITS.searches);
    expect(tools[1]!.max_content_tokens).toBe(TROOLIES_LIMITS.pageTokens);
    const asked = p.messages[0]!.content as string;
    expect(asked).toContain("Today is 2026-12-24");
    expect(asked).toContain("- The runaway kangaroo");
    expect(weekParams(testConfig()).messages[0]!.content).not.toContain("<already>");
  });

  it("tells both looks what the game stays away from", () => {
    for (const system of [TROOLIES_SYSTEM, CHECK_SYSTEM]) expect(system).toContain("elections, wars, immigration, religion");
  });

  it("keeps whole rounds settled by a page the searches surfaced", () => {
    const week = cleanWeek({ claims: [claim(), lie()], trios: [trio()] }, ledger, "2026-12-24");
    expect(week.claims).toHaveLength(2);
    expect(week.claims[0]).toEqual({
      id: "w-20261224-raccoon-broke-into-virginia",
      say: "A raccoon broke into a Virginia liquor store and passed out in the bathroom.",
      troo: true,
      emoji: "🦝",
      topic: "nature",
      level: 2,
      punch: "He slept it off. No charges.",
      story: "An animal control officer found him by the toilet. He sobered up at the shelter and went back to the woods.",
      source: { name: "AP News", url: "https://apnews.com/raccoon" },
    });
    expect(week.claims[1]).toMatchObject({ troo: false, trick: "madeup", level: 3 });
    expect(week.trios[0]).toMatchObject({ title: "The runaway kangaroo", trick: "stretched", says: [{ text: "It got out of its pen on a farm in Ohio." }, { text: "It boarded a city bus by itself.", lie: true }, { text: "Police caught it with a bag of apples." }] });
  });

  it("owns up to a lie it wrote itself, and to nothing else", () => {
    const week = cleanWeek({ claims: [claim({ invented: true }), lie({ invented: true })], trios: [trio({ invented: true })] }, ledger, "2026-12-24");
    expect(week.claims.map((c) => c.ours)).toEqual([undefined, true]);
    expect(week.trios[0]!.ours).toBe(true);
    const said = cleanWeek({ claims: [lie({ invented: false }), lie({ say: "Fish can tell when the ground will shake.", invented: null })], trios: [trio()] }, ledger, "2026-12-24");
    expect([...said.claims, ...said.trios].map((s) => "ours" in s)).toEqual([false, false, false]);
  });

  it("keeps what's behind the two true ones, never a note on the lie, and drops one too long without its round", () => {
    const noted = (notes: (string | null | undefined)[]) => ({ statements: trio().statements.map((s, i) => ({ ...s, ...(notes[i] === undefined ? {} : { note: notes[i] }) })) });
    const says = (notes: (string | null | undefined)[]) => cleanWeek({ trios: [trio(noted(notes))] }, ledger, "2026-12-24").trios[0]!.says.map((s) => s.note);
    expect(says(["It had been out for “three” days.", "It never did.", "Green ones."])).toEqual(['It had been out for "three" days.', undefined, "Green ones."]);
    expect(says([null, null, undefined])).toEqual([undefined, undefined, undefined]);
    expect(says(["a".repeat(TROOLIES_LIMITS.note + 1), null, "Green ones."])).toEqual([undefined, undefined, "Green ones."]);
    // The second look is asked about the statements alone.
    const week = cleanWeek({ trios: [trio(noted(["Three days out.", null, null]))] }, ledger, "2026-12-24");
    expect(checkInstruction(statementsOf(week), "2026-12-24")).not.toContain("Three days out");
  });

  it("sets a trio up in a line that's checked like the rest, and only that line goes when it's too long or doesn't hold up", () => {
    const setup = "A kangaroo got loose in Ohio in December.";
    const weekOf = (line: string | null | undefined) => cleanWeek({ trios: [trio({ setup: line })] }, ledger, "2026-12-24");
    for (const none of [undefined, null, "", "a".repeat(TROOLIES_LIMITS.setup + 1)]) expect(weekOf(none).trios[0]).not.toHaveProperty("setup");
    const week = weekOf(setup);
    expect(week.trios[0]!.setup).toBe(setup);
    const statements = statementsOf(week);
    expect(statements.map((s) => s.text)).toEqual([setup, ...trio().statements.map((s) => s.text)]);
    const say = (first: string) => ({ verdicts: [first, "true", "false", "true"].map((verdict, i) => ({ n: i + 1, verdict, because: "A page says so.", fits: true })) });
    expect(agreedWeek(week, statements, say("true"))).toEqual({ week, dropped: [], rejected: [] });
    const without = agreedWeek(week, statements, say("unclear"));
    expect(without.week).toEqual(weekOf(null));
    expect(without.dropped).toHaveLength(1);
    expect(without.rejected).toEqual([]);
  });
  it("leaves out a round with a page nobody saw, a line too long for the screen, two lies, or one the game has had, and only that round", () => {
    const week = cleanWeek(
      {
        claims: [
          claim({ source_url: "https://apnews.com/made-up" }),
          claim({ say: `A raccoon ${"really ".repeat(14)}broke into a store.` }),
          claim({ story: "x".repeat(TROOLIES_LIMITS.story + 1) }),
          claim({ topic: "gossip" }),
          "nonsense",
          lie(),
          lie(),
        ],
        trios: [
          trio({ statements: trio().statements.map((s) => ({ ...s, lie: true })) }),
          trio({ statements: trio().statements.slice(0, 2) }),
          trio({ title: "The Raccoon, again" }),
          trio(),
        ],
      },
      ledger,
      "2026-12-24",
      ["the raccoon again"],
    );
    // (The second oarfish is the first one over again.)
    expect(week.claims.map((c) => c.say)).toEqual([lie().say]);
    expect(week.trios.map((t) => t.title)).toEqual(["The runaway kangaroo"]);
    expect(cleanWeek(null, ledger, "2026-12-24")).toEqual({ claims: [], trios: [] });
    expect(cleanWeek({ claims: "none" }, ledger, "2026-12-24")).toEqual({ claims: [], trios: [] });
  });

  it("tidies lines into the game's voice: no long dashes, curly quotes or the word viral, one emoji", () => {
    expect(tidy("The “frog” wasn’t a frog — it was  a toad")).toBe('The "frog" wasn\'t a frog, it was a toad');
    expect(tidy("A viral video")).not.toMatch(/viral/i);
    const [odd] = cleanWeek({ claims: [claim({ emoji: "raccoon!" })] }, ledger, "2026-12-24").claims;
    expect(odd!.emoji).toBe("🛰️");
    expect(cleanWeek({ claims: [claim({ emoji: "👩‍🚀" })] }, ledger, "2026-12-24").claims[0]!.emoji).toBe("👩‍🚀");
  });

  it("keeps two or three emoji for the scene around a story's own, and none when what's left is too few", () => {
    const props = (raw: unknown) => cleanWeek({ claims: [claim({ props: raw })] }, ledger, "2026-12-24").claims[0]!.props;
    expect(props(["🍾", "🚽", "💤"])).toEqual(["🍾", "🚽", "💤"]);
    expect(props(["🍾", " 🚽 ", "🍾", "🦝", "🇺🇸", "a bottle", "🧑‍🚀", "💤"])).toEqual(["🍾", "🚽", "🧑‍🚀"]); // Its own, repeats, flags and words go; three at most.
    expect(props(["🍾", "🦝"])).toBeUndefined();
    expect(props(null)).toBeUndefined();
    expect(props(undefined)).toBeUndefined();
  });

  it("names a story by its day and first real words", () => {
    expect(weekId("The Louvre jewel heist", "2026-12-24")).toBe("w-20261224-louvre-jewel-heist");
    expect(weekId("🦝 !!", "2026-12-24")).toBe("w-20261224-story");
    expect(weekId("Extraordinarily ".repeat(8), "2026-12-24").length).toBeLessThanOrEqual(58);
  });

  it("asks the second look about the statements without giving their answers away", () => {
    const week = cleanWeek({ claims: [claim(), lie()], trios: [trio()] }, ledger, "2026-12-24");
    const statements = statementsOf(week);
    expect(statements).toHaveLength(5);
    const asked = checkInstruction(statements, "2026-12-24");
    expect(asked).toContain("1. A raccoon broke into a Virginia liquor store");
    expect(asked).toContain("4. It boarded a city bus by itself. (About: The runaway kangaroo)");
    expect(asked).not.toMatch(/He slept it off|joke account|\blie\b|"troo"|madeup|apnews/i);
    const p = checkParams(testConfig(), statements);
    expect((p.tools as { name: string }[]).map((t) => t.name)).toEqual(["web_search", "web_fetch", CHECK_TOOL]);
  });

  it("keeps only the rounds both looks agree on, every statement of them", () => {
    const week = cleanWeek({ claims: [claim(), lie()], trios: [trio()] }, ledger, "2026-12-24");
    const statements = statementsOf(week);
    const say = (...list: [string, boolean?][]) => ({ verdicts: list.map(([verdict, fits = true], i) => ({ n: i + 1, verdict, because: "A page says so.", fits })) });
    const all = agreedWeek(week, statements, say(["true"], ["false"], ["true"], ["false"], ["true"]));
    expect(all.week).toEqual(week);
    expect(all.dropped).toEqual([]);
    // One statement of the trio unsettled, and the oarfish found true: both rounds go.
    const some = agreedWeek(week, statements, say(["true"], ["true"], ["unclear"], ["false"], ["true"]));
    expect(some.week.claims.map((c) => c.id)).toEqual([week.claims[0]!.id]);
    expect(some.week.trios).toEqual([]);
    expect(some.dropped).toHaveLength(2);
    expect(some.rejected).toEqual([week.claims[1]!.say, week.trios[0]!.title]);
    expect(some.dropped[0]).toContain("written as false, found true");
    // Right, but not for a light game; and one with no verdict at all.
    expect(agreedWeek(week, statements, say(["true", false], ["false"])).week).toEqual({ claims: [week.claims[1]], trios: [] });
    // With no verdict at all, nothing is kept, and nothing is held against it either.
    expect(agreedWeek(week, statements, "nothing useful")).toMatchObject({ week: { claims: [], trios: [] }, rejected: [] });
  });

  it("finds the week in two looks, the second knowing nothing of the first", async () => {
    const { streamer, calls } = scripted([listed([claim(), lie()], [trio()]), verdicts(["true"], ["unclear"], ["true"], ["false"], ["true"])]);
    const found = await findWeek(testConfig(), streamer, [], new Date("2026-12-24T12:00:00Z"));
    expect(found.week.claims.map((c) => c.troo)).toEqual([true]);
    expect(found.week.trios).toHaveLength(1);
    expect(found.dropped).toHaveLength(1);
    expect(found.searches).toBe(2);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.messages).toHaveLength(1);
    expect(JSON.stringify(calls[1]!.messages)).not.toMatch(/slept it off/);
  });

  it("makes no second look when the first found nothing usable", async () => {
    const { streamer, calls } = scripted([listed([claim({ source_url: "https://nowhere.example/x" })])]);
    expect((await findWeek(testConfig(), streamer)).week).toEqual({ claims: [], trios: [] });
    expect(calls).toHaveLength(1);
  });
});

describe("keeping the stories of the week", () => {
  let dir: string;
  let keepers: TrooliesKeeper[];
  const keep = (deps: ConstructorParameters<typeof TrooliesKeeper>[0]) => {
    const k = new TrooliesKeeper(deps);
    keepers.push(k);
    return k;
  };
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "troolies-"));
    keepers = [];
  });
  afterEach(async () => {
    // Nothing still being written when the folder goes.
    await Promise.all(keepers.map((k) => k.settled()));
    await rm(dir, { recursive: true, force: true });
  });

  it("finds them when the game is opened, keeps them, and looks again only when it's time", async () => {
    let now = Date.parse("2026-12-24T12:00:00Z");
    const logs: string[] = [];
    const { streamer, calls } = scripted([
      listed([claim(), lie()], [trio()]),
      verdicts(["true"], ["false"], ["true"], ["false"], ["true"]),
      listed([claim(), claim({ say: "A Labrador was elected mayor of a town in Kentucky.", source_url: PAGES[2] })]),
      verdicts(["true"]),
    ]);
    const make = () => keep({ config: testConfig({ dataDir: dir }), streamer, log: (m) => logs.push(m), now: () => now });
    const keeper = make();
    expect(await keeper.get()).toEqual({ stories: { claims: [], trios: [] }, found_at: null, finding: true });
    await keeper.settled();
    const found = await keeper.get();
    expect(found.finding).toBe(false);
    expect(found.stories.claims).toHaveLength(2);
    expect(found.stories.trios).toHaveLength(1);
    expect(logs[0]).toContain("2 new statements and 1 trios");
    // Kept on disk: a restarted server has them, and doesn't look again within 20 hours.
    now += 19 * HOUR;
    const again = make();
    expect((await again.get()).stories.claims).toHaveLength(2);
    await again.settled();
    expect(calls).toHaveLength(2);
    // The next day's look-up is told what the game has had, and what comes round again is left out.
    now += 2 * HOUR;
    expect((await again.get()).finding).toBe(true);
    await again.settled();
    expect(calls).toHaveLength(4);
    expect(calls[2]!.messages[0]!.content).toContain("- The runaway kangaroo");
    const both = await again.get();
    expect(both.stories.claims.map((c) => c.say.split(" ").slice(0, 2).join(" "))).toEqual(["A Labrador", "A raccoon", "When an"]);
    // After nine days they're no longer this week's.
    now += 8 * DAY + 4 * HOUR;
    const kept = JSON.parse(await readFile(join(dir, "troolies.json"), "utf8"));
    expect(kept.claims).toHaveLength(3);
    const later = keep({ config: testConfig({ dataDir: dir, trooliesHours: 0 }), streamer: null, log: () => {}, now: () => now });
    expect((await later.get()).stories.claims.map((c) => c.say)).toEqual(["A Labrador was elected mayor of a town in Kentucky."]);
  });

  it("finds the day's stories as HQ opens only for a server where someone plays", async () => {
    let now = Date.parse("2026-12-24T12:00:00Z");
    const { streamer, calls } = scripted([listed([claim()]), verdicts(["true"]), listed([lie()]), verdicts(["false"])]);
    const keeper = keep({ config: testConfig({ dataDir: dir }), streamer, log: () => {}, now: () => now });
    await keeper.wake();
    await keeper.settled();
    expect(calls).toHaveLength(0);
    await keeper.get();
    await keeper.settled();
    expect(calls).toHaveLength(2);
    now += DAY;
    await keeper.wake();
    await keeper.settled();
    expect(calls).toHaveLength(4);
    // Nobody has played for a while: HQ opening finds nothing more.
    now += TROOLIES_KEPT.playingMs;
    await keeper.wake();
    await keeper.settled();
    expect(calls).toHaveLength(4);
  });

  it("waits longer after each look-up that fails, also across a restart, and plays on with what it has", async () => {
    let now = Date.parse("2026-12-24T12:00:00Z");
    const logs: string[] = [];
    const overloaded = () => {
      throw new Error("overloaded");
    };
    const { streamer, calls } = scripted([overloaded, overloaded, listed([claim()]), verdicts(["true"])]);
    const make = () => keep({ config: testConfig({ dataDir: dir }), streamer, log: (m) => logs.push(m), now: () => now });
    let keeper = make();
    /** Opened again `ms` later, on a server that has restarted since: whether it looked. */
    const looks = async (ms: number) => {
      now += ms;
      const before = calls.length;
      keeper = make();
      await keeper.get();
      await keeper.settled();
      return calls.length - before;
    };
    expect(await looks(0)).toBe(1);
    expect(logs.join("\n")).toContain("overloaded");
    expect(await looks(TROOLIES_KEPT.retryMs - 1)).toBe(0);
    expect(await looks(1)).toBe(1);
    // Failed twice: twice the wait.
    expect(await looks(TROOLIES_KEPT.retryMs + 1)).toBe(0);
    expect(await looks(TROOLIES_KEPT.retryMs)).toBe(2);
    expect((await keeper.get()).stories.claims).toHaveLength(1);
    // And once one works, the next is a day away again.
    expect(await looks(19 * HOUR)).toBe(0);
  });

  it("counts a look-up that found nothing that holds up as the day's, and doesn't have it written again", async () => {
    let now = Date.parse("2026-12-24T12:00:00Z");
    const { streamer, calls } = scripted([listed([claim(), lie()], [trio()]), verdicts(["unclear"], ["false", false], ["true"], ["true"], ["true"]), listed([]), listed([])]);
    const keeper = keep({ config: testConfig({ dataDir: dir }), streamer, log: () => {}, now: () => now });
    await keeper.get();
    await keeper.settled();
    expect(calls).toHaveLength(2);
    expect(await keeper.get()).toMatchObject({ stories: { claims: [], trios: [] }, found_at: null, finding: false });
    now += 19 * HOUR;
    expect((await keeper.get()).finding).toBe(false);
    now += HOUR;
    expect((await keeper.get()).finding).toBe(true);
    await keeper.settled();
    const told = String(calls[2]!.messages[0]!.content);
    for (const past of [claim().say, lie().say, trio().title]) expect(told).toContain(`- ${past}`);
  });

  it("finds nothing when it's turned off, and gives samples in demo mode", async () => {
    const off = keep({ config: testConfig({ dataDir: dir, trooliesHours: 0 }), streamer: scripted([]).streamer, log: () => {} });
    expect(await off.get()).toMatchObject({ stories: { claims: [], trios: [] }, finding: false });
    const demo = keep({ config: testConfig({ dataDir: join(dir, "demo"), demo: true }), streamer: null, log: () => {} });
    await demo.get();
    await demo.settled();
    expect((await demo.get()).stories).toMatchObject({ claims: [{ troo: true }, { troo: false }], trios: [{ title: "Venus, our odd neighbor" }] });
    expect(demoWeek("2026-12-24").trios[0]!.says.filter((s) => s.lie)).toHaveLength(1);
  });
});
