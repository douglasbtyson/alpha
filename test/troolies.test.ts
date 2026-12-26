import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  agreedWeek,
  asPlayed,
  borneOut,
  CHECK_SYSTEM,
  CHECK_TOOL,
  checkInstruction,
  checkParams,
  cleanWeek,
  demoWeek,
  findWeek,
  givenAway,
  NO_WEEK,
  PROOF_TOOL,
  proofInstruction,
  proofParams,
  statementsOf,
  tidy,
  toldLines,
  TROOLIES_LIMITS,
  TROOLIES_SYSTEM,
  TROOLIES_TOOL,
  weekId,
  weekParams,
  type Week,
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

const bigOne = (over: Record<string, unknown> = {}) => ({
  title: "The great wolf hunt",
  intro: "In April 2026, a young wolf slipped out of a zoo in South Korea, and a whole city went looking for him.",
  questions: [
    { ask: "How did Neukgu the wolf get out?", right: "He dug a hole under the fence.", wrong: ["He learned to open the gate.", "He hid in the food truck."], because: "The two-year-old dug his way out of his enclosure on April 8." },
    { ask: "A photo showed him at a city intersection. What did the city do?", right: "Texted a warning to residents", wrong: ["Closed downtown for a day", "Called off school for a week"], because: "An emergency text went out saying he was nearby." },
    { ask: "And where did that photo come from?", right: "A man playing around with AI", wrong: ["A taxi's dashboard camera", "A movie shot there in 2019"], because: "A man told police he made it \"just for fun.\"" },
  ],
  punch: "The wolf was real. The photo wasn't.",
  story: "More than 300 people joined the hunt. After nine days on the run, the real Neukgu was caught and went home to the zoo.",
  emoji: "🐺",
  props: ["🤖", "🏠", "📸"],
  topic: "ai",
  source_name: "PetaPixel",
  source_url: "https://petapixel.com/wolf",
  ...over,
});

/** The same with all four of the questions that are asked for: this one third, before the best one. */
const FOURTH = { ask: "How did the hunt end?", right: "He was caught after nine days", wrong: ["He walked back in by himself", "He moved in with a farm dog"], because: "He'd gotten a little thinner." };
const four = (over: Record<string, unknown> = {}, ...questions: Record<string, unknown>[]) => {
  const [one, two, three] = bigOne().questions;
  return bigOne({ questions: questions.length ? questions : [one, two, FOURTH, { ...three, ask: "Where did the photo of him in the city come from?" }], ...over });
};

/** The pages these rounds rest on, as a search would bring them up. */
const PAGES = ["https://apnews.com/raccoon", "https://www.smithsonianmag.com/oarfish", "https://www.nbcnews.com/kangaroo", "https://petapixel.com/wolf"];
const ledger = { has: (url: string) => PAGES.includes(url) };
const searched = (query: string, ...urls: string[]) => [
  { type: "server_tool_use", id: "s1", name: "web_search", input: { query } },
  { type: "web_search_tool_result", tool_use_id: "s1", content: urls.map((url) => ({ type: "web_search_result", url, title: url, encrypted_content: "x", page_age: null })) },
];
const listed = (claims: unknown[], trios: unknown[] = [], big_one: unknown = null) => message([...searched("odd news this week", ...PAGES), { type: "tool_use", id: "t1", name: TROOLIES_TOOL, input: { claims, trios, big_one } }], "tool_use");
const verdicts = (...list: [verdict: string, fits?: boolean][]) =>
  message([...searched("raccoon liquor store"), { type: "tool_use", id: "t2", name: CHECK_TOOL, input: { verdicts: list.map(([verdict, fits = true], i) => ({ n: i + 1, verdict, because: "A page says so.", fits })) } }], "tool_use");
/** The third look: every line borne out by its page, or as given ("no", "unread"). */
const readings = (...list: string[]) => message([{ type: "tool_use", id: "t3", name: PROOF_TOOL, input: { readings: (list.length ? list : Array.from({ length: 30 }, () => "yes")).map((reading, i) => ({ n: i + 1, reading, because: "The page says so." })) } }], "tool_use");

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
    expect(asked).toContain(`${TROOLIES_LIMITS.claims} statements (about half of them true) and 2 trios`);
    expect(weekParams(testConfig()).messages[0]!.content).not.toContain("<already>");
  });

  it("asks for a Big One when it's time for one, and for fewer of the others beside it", () => {
    const [plain, big] = [false, true].map((boss) => weekParams(testConfig(), new Date("2026-12-24T12:00:00Z"), [], boss));
    const asks = (p: typeof plain) => String(p!.messages[0]!.content);
    const schema = (p: typeof plain) => JSON.stringify((p!.tools as { name: string }[]).find((t) => t.name === TROOLIES_TOOL));
    expect(asks(big)).toContain(`${TROOLIES_LIMITS.withBoss.claims} statements (about half of them true) and 1 trio,`);
    expect(asks(big)).toContain("Write one Big One too");
    expect(schema(big)).toContain("big_one");
    expect(asks(plain) + schema(plain)).not.toMatch(/big.one/i);
    // As many searches either way, so it costs about the same.
    const searches = (p: typeof plain) => (p!.tools as { max_uses?: number }[])[0]!.max_uses;
    expect(searches(big)).toBe(searches(plain));
  });

  it("tells every look what each field is for, and asks for all of them, also those a round may do without", () => {
    const shown = (p: ReturnType<typeof weekParams>) => (p.tools as { input_schema?: Record<string, unknown> }[]).at(-1)!.input_schema!;
    const objects = (s: unknown): { properties: object; required?: string[] }[] =>
      Array.isArray(s) ? s.flatMap(objects) : s && typeof s === "object" ? [...((s as { type?: string }).type === "object" ? [s as { properties: object }] : []), ...Object.values(s).flatMap(objects)] : [];
    const written = shown(weekParams(testConfig(), new Date(), [], true));
    for (const schema of [written, shown(checkParams(testConfig(), [])), shown(proofParams(testConfig(), []))]) {
      expect(objects(schema).length).toBeGreaterThan(1);
      for (const o of objects(schema)) expect(o.required).toEqual(Object.keys(o.properties));
    }
    // What's said of a field that may be missing or null gets there too.
    for (const said of ["Only for a lie: true when you wrote it", "Three more emoji", "Each of the two true ones needs one", "for someone who hasn't heard of it", "or null when no story this week is worth it", "null for a true one"])
      expect(JSON.stringify(written)).toContain(said);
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
  it("keeps a Big One whole, its right answers in different places, and always the same way", () => {
    const [big] = cleanWeek({ big_one: bigOne() }, ledger, "2026-12-24").bosses;
    expect(big).toMatchObject({ id: "w-20261224-great-wolf-hunt", title: "The great wolf hunt", topic: "ai", emoji: "🐺", source: { name: "PetaPixel" } });
    expect(big!.steps.map((q) => q.options[q.right])).toEqual(["He dug a hole under the fence", "Texted a warning to residents", "A man playing around with AI"]);
    expect(big!.steps.map((q) => q.options.filter((_, i) => i !== q.right).sort())).toEqual([["He hid in the food truck", "He learned to open the gate"], ["Called off school for a week", "Closed downtown for a day"], ["A movie shot there in 2019", "A taxi's dashboard camera"]]);
    expect(cleanWeek({ big_one: bigOne() }, ledger, "2026-12-24").bosses[0]!.steps).toEqual(big!.steps);
    // Whatever the story, the three right answers are never all in one place, and each place has about as many as the others.
    const ways = Array.from({ length: 600 }, (_, i) => cleanWeek({ big_one: bigOne({ title: `Wolf number ${i}000` }) }, ledger, "2026-12-24").bosses[0]!.steps);
    const places = ways.map((steps) => steps.map((q) => q.right).join(""));
    expect(new Set(places).size).toBe(24);
    for (const one of ["000", "111", "222"]) expect(places).not.toContain(one);
    for (const at of ["0", "1", "2"]) expect([...places.join("")].filter((x) => x === at).length / 1800).toBeCloseTo(1 / 3, 1);
    // Straight ahead there's room for the longest: a wrong one there is the longer of the two.
    for (const q of ways.flat()) if (q.right) expect(q.options[0].length).toBeGreaterThanOrEqual(q.options.find((_, i) => i && i !== q.right)!.length);
  });

  it("asks a Big One's question with two answers when only one of its wrong ones fits", () => {
    const step = (wrong: string[]) => cleanWeek({ big_one: bigOne({ questions: [{ ...bigOne().questions[0], wrong }, ...bigOne().questions.slice(1)] }) }, ledger, "2026-12-24").bosses[0]?.steps[0];
    const [dug, gate] = ["He dug a hole under the fence", "He learned to open the gate"];
    for (const wrong of [[gate], [gate, "x".repeat(TROOLIES_LIMITS.option + 1)], [gate, "He learned to open the gate."], [gate, ""]]) {
      const got = step(wrong)!;
      expect([...got.options].sort()).toEqual([dug, gate].sort());
      expect(got.options[got.right]).toBe(dug);
    }
    // (A third wrong one is one too many, and with none there's no question.)
    expect(step([gate, "He hid in the food truck", "He swam"])!.options).toHaveLength(3);
    expect(step([])).toBeUndefined();
  });

  it("writes a Big One with a question to spare, and plays the three that hold up", () => {
    const answers = (week: Week) => week.bosses.map((b) => b.steps.map((q) => q.options[q.right]));
    const [dug, texted, caught, man] = four().questions.map((q) => (q as { right: string }).right.replace(/\.$/, "")) as [string, string, string, string];
    const week = cleanWeek({ big_one: four() }, ledger, "2026-12-24");
    expect(answers(week)).toEqual([[dug, texted, caught, man]]);
    // All four hold up: the first and the best one, which comes last, are always among the three.
    expect(answers(asPlayed(week))).toEqual([[dug, caught, man]]);
    expect(asPlayed(cleanWeek({ big_one: bigOne() }, ledger, "2026-12-24"))).toEqual(cleanWeek({ big_one: bigOne() }, ledger, "2026-12-24"));
    // Whichever three are left, their right answers are never all in one place.
    for (let i = 0; i < 60; i++) {
      const { steps } = cleanWeek({ big_one: four({ title: `Wolf number ${i}000` }) }, ledger, "2026-12-24").bosses[0]!;
      for (const at of [0, 1, 2]) expect(steps.filter((q) => q.right === at).length).toBeLessThan(3);
    }
    // One that doesn't fit its button, or that the intro has given away, is left out; two of them take the story along.
    const long = { ...FOURTH, right: "He was caught after nine long days of hiding" };
    const [one, two, three, last] = four().questions;
    expect(answers(cleanWeek({ big_one: four({}, one!, two!, long, last!) }, ledger, "2026-12-24"))).toEqual([[dug, texted, man]]);
    const told = "In 2026 a wolf got out of a zoo, and a man playing with AI made a photo of him.";
    expect(answers(cleanWeek({ big_one: four({ intro: told }) }, ledger, "2026-12-24"))).toEqual([[dug, texted, caught]]);
    expect(cleanWeek({ big_one: four({ intro: told }, one!, two!, long, last!) }, ledger, "2026-12-24").bosses).toEqual([]);

    // The second look can't settle one of them, or says it's the other answer: the story stays without it.
    const statements = statementsOf(week);
    const good = statements.map((s) => s.want as string);
    const say = (list: string[], fits: (i: number) => boolean = () => true) => ({ verdicts: list.map((verdict, i) => ({ n: i + 1, verdict, because: "A page says so.", fits: fits(i) })) });
    const but = (...at: number[]) => good.map((v, i) => (at.includes(i) ? "unclear" : v));
    expect(statements).toHaveLength(5);
    expect(answers(agreedWeek(week, statements, say(good)).week)).toEqual([[dug, texted, caught, man]]);
    const some = agreedWeek(week, statements, say(but(2)));
    expect(answers(some.week)).toEqual([[dug, caught, man]]);
    expect(some.dropped).toHaveLength(1);
    expect(some.rejected).toEqual([]);
    // Two of them, what sets it up, or one that isn't for a light game: it goes, and isn't written again.
    for (const off of [say(but(2, 4)), say(but(0)), say(good, (i) => i !== 3)]) expect(agreedWeek(week, statements, off)).toMatchObject({ week: { bosses: [] }, rejected: ["The great wolf hunt"] });

    // And the third look: what its page doesn't bear out goes as well, while there are three without it.
    const lines = toldLines(week);
    const read = (...no: number[]) => ({ readings: lines.map((_, i) => ({ n: i + 1, reading: no.includes(i) ? "no" : "yes", because: "It says otherwise." })) });
    expect(answers(borneOut(week, lines, read(0)).week)).toEqual([[texted, caught, man]]);
    expect(borneOut(week, lines, read(0)).rejected).toEqual([]);
    for (const no of [read(0, 1), read(4)]) expect(borneOut(week, lines, no)).toMatchObject({ week: { bosses: [] }, rejected: ["The great wolf hunt"] });
    // One after the other: what the second look left out is no longer there for the third to read.
    expect(toldLines(some.week).map((x) => x.step)).toEqual([0, 1, 2, undefined]);
    expect(borneOut(some.week, toldLines(some.week), read(1)).week.bosses).toEqual([]);
  });

  it("leaves out a Big One that isn't whole, doesn't fit its buttons, or gives an answer away before it's asked", () => {
    const kept = (over: Record<string, unknown>) => cleanWeek({ big_one: bigOne(over) }, ledger, "2026-12-24").bosses.length;
    const with3 = (over: Record<string, unknown>) => ({ questions: [...bigOne().questions.slice(0, 2), { ...bigOne().questions[2], ...over }] });
    expect(kept({})).toBe(1);
    expect(kept({ questions: bigOne().questions.slice(0, 2) })).toBe(0);
    expect(kept({ questions: [...bigOne().questions, bigOne().questions[0]] })).toBe(1); // (The fourth has been told: it goes by itself.)
    expect(kept({ source_url: "https://nowhere.example/x" })).toBe(0);
    expect(kept({ intro: "x".repeat(TROOLIES_LIMITS.intro + 1) })).toBe(0);
    expect(kept(with3({ right: "A photographer with an extraordinarily long lens" }))).toBe(0);
    expect(kept(with3({ right: "Counterintelligence" }))).toBe(0);
    expect(kept(with3({ right: "Cryptocurrency fans" }))).toBe(1); // Long, but the game writes it smaller.
    expect(kept(with3({ wrong: ["A taxi's dashboard camera", "a man, playing around with AI!"] }))).toBe(0);
    expect(kept(with3({ wrong: "A taxi's dashboard camera" }))).toBe(0);
    expect(kept(with3({ because: "" }))).toBe(0);
    // The one that's marked as the twist is asked last, wherever it was written; unless another would give it away there.
    const [dug, texted, fourth, photo] = four().questions;
    const order = (...questions: Record<string, unknown>[]) => cleanWeek({ big_one: four({}, ...questions) }, ledger, "2026-12-24").bosses[0]!.steps.map((q) => q.ask);
    const plain = order(dug!, texted!, fourth!, photo!);
    expect(plain).toHaveLength(4);
    expect(order(dug!, { ...photo!, twist: true }, texted!, fourth!)).toEqual([plain[0], plain[1], plain[2], plain[3]]);
    expect(order({ ...dug!, twist: true }, texted!, fourth!, photo!)).toEqual([plain[1], plain[2], plain[3], plain[0]]);
    const told = { ...fourth!, because: `${(photo as { right: string }).right}. ${(photo as { because: string }).because}` };
    expect(order(dug!, { ...photo!, twist: true }, texted!, told)[1]).toBe(plain[3]);
    expect(cleanWeek({ big_one: null }, ledger, "2026-12-24").bosses).toEqual([]);
    expect(cleanWeek({ big_one: "a wolf" }, ledger, "2026-12-24").bosses).toEqual([]);
    expect(cleanWeek({ big_one: bigOne() }, ledger, "2026-12-24", ["The Great Wolf Hunt"]).bosses).toEqual([]);
    // The intro has it, or what's said after an earlier question does.
    expect(kept({ intro: "In 2026 a wolf got out of a zoo, and a man playing with AI made a photo of him." })).toBe(0);
    expect(givenAway({ ask: "Who took it?", right: "A news photographer", wrong: ["Nobody. It was AI", "The wolf"] }, "An Associated Press photographer was there for the news.")).toBe(true);
    expect(givenAway({ ask: "Who took it?", right: "A news photographer", wrong: ["Nobody. It was AI", "The wolf"] }, "A photographer was there.")).toBe(false);
    // Only what sets the answer apart from the others counts.
    expect(givenAway({ ask: "Which way did it go?", right: "Out the front door", wrong: ["Through a window", "Out the back door"] }, "It went for the door.")).toBe(false);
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
    expect(cleanWeek(null, ledger, "2026-12-24")).toEqual(NO_WEEK);
    expect(cleanWeek({ claims: "none" }, ledger, "2026-12-24")).toEqual(NO_WEEK);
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

  it("has the second look answer a Big One's questions, with all the answers in front of it and none marked", () => {
    const week = cleanWeek({ big_one: bigOne() }, ledger, "2026-12-24");
    const [big] = week.bosses;
    const statements = statementsOf(week);
    expect(statements.map((s) => s.want)).toEqual(["true", ...big!.steps.map((q) => ["first", "second", "third"][q.right])]);
    const asked = checkInstruction(statements, "2026-12-24");
    expect(asked).toContain("statements and questions");
    expect(asked).toContain("1. In April 2026, a young wolf slipped out");
    expect(asked).toContain(`2. How did Neukgu the wolf get out? First: ${big!.steps[0]!.options[0]}. Second: ${big!.steps[0]!.options[1]}. Third: ${big!.steps[0]!.options[2]}. (About: The great wolf hunt)`);
    expect(asked).not.toMatch(/just for fun|\bright\b|two-year-old|The photo wasn't/i);
    const say = (...list: string[]) => ({ verdicts: list.map((verdict, i) => ({ n: i + 1, verdict, because: "A page says so.", fits: true })) });
    const good = statements.map((s) => s.want);
    expect(agreedWeek(week, statements, say(...good)).week.bosses).toEqual([big]);
    // One answer it finds otherwise, can't settle, or sees both sides of: the whole story goes.
    for (const [i, off] of [[0, "unclear"], [1, good[1] === "third" ? "second" : "third"], [3, "unclear"], [2, "true"]] as const) {
      const got = agreedWeek(week, statements, say(...good.map((v, j) => (j === i ? off : v))));
      expect(got.week.bosses).toEqual([]);
      expect(got.rejected).toEqual(["The great wolf hunt"]);
      expect(got.dropped[0]).toContain(`written as ${good[i]}, found ${off}`);
    }
  });

  it("has everything that's told read against its page, each page opened once, the Big One's first", () => {
    const notes = [{ text: "It got out of its pen on a farm in Ohio.", lie: false, note: "The gate was open." }, { text: "It boarded a city bus by itself.", lie: true }, { text: "Police caught it with a bag of apples.", lie: false, note: "Granny Smiths." }];
    const week = cleanWeek({ claims: [claim(), lie()], trios: [trio({ statements: notes })], big_one: bigOne() }, ledger, "2026-12-24");
    const lines = toldLines(week);
    expect(lines.map((x) => x.id.slice(11))).toEqual([...Array(4).fill("great-wolf-hunt"), ...Array(3).fill("runaway-kangaroo"), "raccoon-broke-into-virginia", "when-oarfish-washes-ashore"]);
    expect(lines[0]!.text).toBe("How did Neukgu the wolf get out? He dug a hole under the fence. The two-year-old dug his way out of his enclosure on April 8.");
    expect(lines[7]!.text).toBe(`${claim().punch} ${claim().story}`);
    const asked = proofInstruction(lines, "2026-12-24");
    for (const url of PAGES) expect(asked.split(url)).toHaveLength(2);
    expect(asked.indexOf("petapixel")).toBeLessThan(asked.indexOf("nbcnews"));
    expect(asked).toContain("each of the 9 lines");
    // It only opens pages: that costs next to nothing.
    const tools = proofParams(testConfig(), lines).tools as { name: string; max_uses?: number }[];
    expect(tools.map((t) => t.name)).toEqual(["web_fetch", PROOF_TOOL]);
    expect(tools[0]!.max_uses).toBe(TROOLIES_LIMITS.proofFetches);

    const read = (...list: string[]) => ({ readings: list.map((reading, i) => ({ n: i + 1, reading, because: "It says otherwise." })) });
    const all = Array(9).fill("yes") as string[];
    const but = (...at: number[]) => all.map((v, i) => (at.includes(i) ? "no" : v));
    expect(borneOut(week, lines, read(...all))).toEqual({ week, dropped: [], rejected: [] });
    // A page that wouldn't open, or no reading at all, leaves a round as the first two looks had it.
    expect(borneOut(week, lines, read(...Array(9).fill("unread"))).week).toEqual(week);
    expect(borneOut(week, lines, "nothing useful")).toEqual({ week, dropped: [], rejected: [] });
    expect(borneOut(week, lines, read(...but(2))).week).toMatchObject({ bosses: [], trios: [{}], claims: [{}, {}] });
    // A trio only loses the note; a line told at its end takes the round with it.
    expect(borneOut(week, lines, read(...but(5))).week.trios[0]!.says.map((s) => s.note)).toEqual(["The gate was open.", undefined, undefined]);
    expect(borneOut(week, lines, read(...but(6))).week.trios).toEqual([]);
    const some = borneOut(week, lines, read(...but(3, 8)));
    expect(some.week.claims.map((c) => c.say)).toEqual([claim().say]);
    expect(some.rejected).toEqual([lie().say, "The great wolf hunt"]);
    expect(some.dropped).toHaveLength(2);
    expect(some.dropped[0]).toContain("its page doesn't bear it out: It says otherwise.");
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
    expect(agreedWeek(week, statements, say(["true", false], ["false"])).week).toEqual({ claims: [week.claims[1]], trios: [], bosses: [] });
    // With no verdict at all, nothing is kept, and nothing is held against it either.
    expect(agreedWeek(week, statements, "nothing useful")).toMatchObject({ week: NO_WEEK, rejected: [] });
  });

  it("finds the week in three looks, the second knowing nothing of the first, the third reading only what's told", async () => {
    const { streamer, calls } = scripted([listed([claim(), lie()], [trio()]), verdicts(["true"], ["unclear"], ["true"], ["false"], ["true"]), readings()]);
    const found = await findWeek(testConfig(), streamer, [], new Date("2026-12-24T12:00:00Z"));
    expect(found.week.claims.map((c) => c.troo)).toEqual([true]);
    expect(found.week.trios).toHaveLength(1);
    expect(found.dropped).toHaveLength(1);
    expect(found.searches).toBe(2);
    expect(found.unread).toBeNull();
    expect(calls).toHaveLength(3);
    expect(calls[1]!.messages).toHaveLength(1);
    expect(JSON.stringify(calls[1]!.messages)).not.toMatch(/slept it off/);
    expect(calls[2]!.messages).toHaveLength(1);
    expect(JSON.stringify(calls[2]!.messages)).toMatch(/slept it off/);
    expect(JSON.stringify(calls[2]!.messages)).not.toMatch(/oarfish/);
  });

  it("finds a Big One when it's asked for one, and leaves out what its page doesn't bear out", async () => {
    const now = new Date("2026-12-24T12:00:00Z");
    const rights = (big: unknown) => statementsOf(cleanWeek({ big_one: big }, ledger, "2026-12-24")).map((s): [string] => [s.want]);
    const look = (...read: string[]) => scripted([listed([claim()], [], bigOne()), verdicts(["true"], ...rights(bigOne())), readings(...read)]);
    const good = look();
    const found = await findWeek(testConfig(), good.streamer, [], now, { boss: true });
    expect(String(good.calls[0]!.messages[0]!.content)).toContain("Write one Big One too");
    expect(found.week.bosses.map((b) => b.title)).toEqual(["The great wolf hunt"]);
    expect(found.week.claims).toHaveLength(1);
    // Of four questions that all held up, the game gets three; and it gets three when the third look fails.
    for (const last of [[readings()], []]) {
      const { week, unread } = await findWeek(testConfig(), scripted([listed([claim()], [], four()), verdicts(["true"], ...rights(four())), ...last]).streamer, [], now, { boss: true });
      expect(week.bosses[0]!.steps.map((q) => q.ask)).toEqual(["How did Neukgu the wolf get out?", "How did the hunt end?", "Where did the photo of him in the city come from?"]);
      expect(unread === null).toBe(last.length > 0);
    }
    const bad = await findWeek(testConfig(), look("yes", "yes", "no", "yes", "yes").streamer, [], now, { boss: true });
    expect(bad.week).toMatchObject({ bosses: [], claims: [{ say: claim().say }] });
    expect(bad.rejected).toEqual(["The great wolf hunt"]);
  });

  it("keeps what the first two looks agreed on when the third fails, and says so", async () => {
    const { streamer } = scripted([
      listed([claim()]),
      verdicts(["true"]),
      () => {
        throw new Error("overloaded");
      },
    ]);
    const found = await findWeek(testConfig(), streamer);
    expect(found.week.claims).toHaveLength(1);
    expect(found.unread).toBe("overloaded");
  });

  it("makes no second look when the first found nothing usable", async () => {
    const { streamer, calls } = scripted([listed([claim({ source_url: "https://nowhere.example/x" })])]);
    expect((await findWeek(testConfig(), streamer)).week).toEqual(NO_WEEK);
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
      readings(),
      listed([claim(), claim({ say: "A Labrador was elected mayor of a town in Kentucky.", source_url: PAGES[2] })]),
      verdicts(["true"]),
      readings(),
    ]);
    const make = () => keep({ config: testConfig({ dataDir: dir }), streamer, log: (m) => logs.push(m), now: () => now });
    const keeper = make();
    expect(await keeper.get()).toEqual({ stories: NO_WEEK, found_at: null, finding: true });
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
    expect(calls).toHaveLength(3);
    // The next day's look-up is told what the game has had, and what comes round again is left out.
    now += 2 * HOUR;
    expect((await again.get()).finding).toBe(true);
    await again.settled();
    expect(calls).toHaveLength(6);
    expect(calls[3]!.messages[0]!.content).toContain("- The runaway kangaroo");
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
    const { streamer, calls } = scripted([listed([claim()]), verdicts(["true"]), readings(), listed([lie()]), verdicts(["false"]), readings()]);
    const keeper = keep({ config: testConfig({ dataDir: dir }), streamer, log: () => {}, now: () => now });
    await keeper.wake();
    await keeper.settled();
    expect(calls).toHaveLength(0);
    await keeper.get();
    await keeper.settled();
    expect(calls).toHaveLength(3);
    now += DAY;
    await keeper.wake();
    await keeper.settled();
    expect(calls).toHaveLength(6);
    // Nobody has played for a while: HQ opening finds nothing more.
    now += TROOLIES_KEPT.playingMs;
    await keeper.wake();
    await keeper.settled();
    expect(calls).toHaveLength(6);
  });

  it("asks for a Big One every other day, and for one again the next day when none held up", async () => {
    let now = Date.parse("2026-12-24T08:00:00Z");
    const logs: string[] = [];
    const none = () => [listed([])];
    const wolf = (i: number, ...right: string[]) => {
      const written = bigOne({ title: `Wolf number ${i}000` });
      const day = new Date(now).toISOString().slice(0, 10);
      const good = statementsOf(cleanWeek({ big_one: written }, ledger, day)).map((s): [string] => [s.want]);
      return [listed([], [], written), right.length ? verdicts(...right.map((v): [string] => [v])) : verdicts(...good), readings()];
    };
    /** Played at eight each morning: whether a Big One was asked for, and the ones the game has then. */
    const morning = async (script: ReturnType<typeof none>) => {
      const { streamer, calls } = scripted(script);
      const keeper = keep({ config: testConfig({ dataDir: dir }), streamer, log: (m) => logs.push(m), now: () => now });
      await keeper.get();
      await keeper.settled();
      const has = (await keeper.get()).stories.bosses.map((b) => b.title);
      now += DAY + 60_000;
      return { asked: String(calls[0]!.messages[0]!.content).includes("Big One"), has };
    };
    expect(await morning(wolf(1, "true", "unclear", "unclear", "unclear"))).toEqual({ asked: true, has: [] });
    expect(logs.at(-1)).toContain("no Big One");
    expect(await morning(wolf(2))).toEqual({ asked: true, has: ["Wolf number 2000"] });
    expect(logs.at(-1)).toContain('a Big One ("Wolf number 2000")');
    expect(await morning(none())).toEqual({ asked: false, has: ["Wolf number 2000"] });
    expect(await morning(wolf(3))).toEqual({ asked: true, has: ["Wolf number 3000", "Wolf number 2000"] });
    // None of them is written again, what didn't hold up included.
    const { streamer, calls } = scripted([listed([])]);
    const keeper = keep({ config: testConfig({ dataDir: dir }), streamer, log: () => {}, now: () => now });
    await keeper.get();
    await keeper.settled();
    for (const n of [1, 2, 3]) expect(String(calls[0]!.messages[0]!.content)).toContain(`- Wolf number ${n}000`);
  });

  it("waits longer after each look-up that fails, also across a restart, and plays on with what it has", async () => {
    let now = Date.parse("2026-12-24T12:00:00Z");
    const logs: string[] = [];
    const overloaded = () => {
      throw new Error("overloaded");
    };
    const { streamer, calls } = scripted([overloaded, overloaded, listed([claim()]), verdicts(["true"]), readings()]);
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
    expect(await looks(TROOLIES_KEPT.retryMs)).toBe(3);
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
    expect(await off.get()).toMatchObject({ stories: NO_WEEK, finding: false });
    const demo = keep({ config: testConfig({ dataDir: join(dir, "demo"), demo: true }), streamer: null, log: () => {} });
    await demo.get();
    await demo.settled();
    expect((await demo.get()).stories).toMatchObject({ claims: [{ troo: true }, { troo: false }], trios: [{ title: "Venus, our odd neighbor" }], bosses: [{ title: "Mail for the aliens" }] });
    expect(demoWeek("2026-12-24").trios[0]!.says.filter((s) => s.lie)).toHaveLength(1);
    expect(demoWeek("2026-12-24").bosses[0]!.steps.map((q) => q.options[q.right])).toEqual(["A gold-plated record", '"Johnny B. Goode"', "Out between the stars"]);
  });
});
