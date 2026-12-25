/**
 * This week's stories for Troolies, the game in the iPhone app (the owner asked for it in December
 * 2026: "make users enjoy learning the true story around major/trending things that are happening
 * that are misunderstood or untrue"; docs/troolies.md). The game comes with stories of its own;
 * these are the ones from the news.
 *
 * It takes two looks, because in a game about truth a wrong answer is the worst thing that could
 * happen. First Claude searches the web for what has been going around lately that people get wrong,
 * and for real news that sounds made up, and writes it as rounds: statements that are true or false
 * (Troo or Lie), and stories told in two true statements and a lie (Pop the Lie). A round is kept
 * only when the page that settles it really came up in the searches. Then a second Claude is given
 * nothing but the statements, without the answers, and looks each one up for itself. Only a round
 * both agree on, and that the second finds fit for a light game for all ages, gets into the game.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import type { Config } from "../config.js";
import { supportsFallbacks } from "../knowledge/triage.js";
import { supportsFast, type Streamer } from "./analyzer.js";
import { runFind } from "./finds.js";
import type { UrlLedger } from "./grounding.js";
import { lessViral } from "./wording.js";

type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

export const TROOLIES_LIMITS = {
  /** How many of each one look-up asks for: some won't get past the second look. */
  claims: 7,
  trios: 2,
  /** Web searches each look may make (about a cent each), and pages it may open (a fraction of a cent). */
  searches: 5,
  checkSearches: 7,
  fetches: 5,
  /** The most of a page either look reads. */
  pageTokens: 8000,
  maxTokens: 16000,
  /** The longest each line may be for the game's screens. A longer one leaves the round out: cut short, it could say something else. */
  say: 100,
  punch: 56,
  story: 200,
  title: 34,
  setup: 50,
  text: 82,
  note: 64,
  sourceName: 36,
} as const;

/** How a story that isn't true fools people, as the game names it (mobile/src/lib/troolies/tricks.ts). */
export const TRICKS = ["old", "swapped", "ai", "joke", "half", "numbers", "quote", "madeup", "stretched", "scam"] as const;
/** What a story is about: its corner of the game's sky. */
export const TOPICS = ["ai", "photos", "space", "nature", "science", "tech", "money", "food", "history", "culture"] as const;

interface WeekStory {
  id: string;
  emoji: string;
  /** Two or three more that show how it really went, around it in the picture its answer opens on. */
  props?: string[];
  topic: (typeof TOPICS)[number];
  level: 1 | 2 | 3;
  /** The bold line once it's revealed. */
  punch: string;
  /** The true story, in a sentence or two. */
  story: string;
  /** The page that settles it. */
  source: { name: string; url: string };
}

/** Troo or Lie: one statement. */
export interface WeekClaim extends WeekStory {
  say: string;
  troo: boolean;
  trick?: (typeof TRICKS)[number];
  /** A lie written for the round, not something people say: the game owns up to it. */
  ours?: true;
}

/** Pop the Lie: two true statements and one lie about the same story. */
export interface WeekTrio extends WeekStory {
  title: string;
  /** What that is, in a line, for someone who hasn't heard of it. */
  setup?: string;
  /** `note`: what's behind a true one, in a few words. */
  says: { text: string; lie?: true; note?: string }[];
  trick: (typeof TRICKS)[number];
  /** Its lie was written for the round, not something people say. */
  ours?: true;
}

export interface Week {
  claims: WeekClaim[];
  trios: WeekTrio[];
}

export const TROOLIES_TOOL = "list_rounds";
export const CHECK_TOOL = "give_verdicts";

const emoji = z.string().describe('One emoji that pictures what it\'s about, never how it ends (no 🚫, and no 🤖 on a video that turns out to be AI\'s): "🦝", "🚀". Just the emoji.');
const props = z
  .array(z.string())
  .nullish()
  .describe('Two or three more emoji that show how it really went, drawn around the first one once the answer is out, so these may give it away: for the raccoon that broke into a liquor store, "🍾", "🚽", "💤". Each one emoji, none twice, no flags, nothing violent.');
const topic = z.enum(TOPICS).describe('What it\'s about. "photos" is for pictures and videos, "nature" for animals, weather and Earth, "culture" for movies, music and sports, "money" for brands, shopping and scams.');
const level = z.number().describe("1: most people get it right. 2: a coin flip. 3: fools most people. Mostly 2 and 3.");
const punch = z
  .string()
  .describe(
    'The bold line when the answer shows, under 48 characters: one new, everyday detail told with a straight face ("He slept it off. No charges."). Not a second "no", not the answer said again, not a pun for its own sake, and nobody and nothing the statement hasn\'t mentioned. Never an insult, never "you were fooled".',
  );
const story = z.string().describe("The true story in one or two short sentences, under 170 characters. For a lie, what's true instead, and where it came from if that's the fun part.");
const sourceName = z.string().describe('Who settles it, short: "AP News", "NASA", "Snopes".');
const sourceUrl = z.string().describe("The page that settles it, exactly as it appeared in your search results.");
const trick = z
  .enum(TRICKS)
  .describe(
    "How the lie fools people. old: real, but from another time. swapped: a real picture with the wrong story. ai: made with AI. joke: a joke or satire taken for news. half: true, minus the part that changes everything. numbers: bent numbers. quote: they never said it. madeup: invented. stretched: a grain of truth that grew. scam: bait for your money or data.",
  );

const invented = z.boolean().nullish().describe("Only for a lie: true when you wrote it for the round, false when people really said or shared it. The game owns up to the ones it made up.");

const ClaimInput = z.object({
  say: z.string().describe('The statement, true or false exactly as worded: one plain full sentence under 90 characters, said the way people say it, with no hint of the answer (no "supposedly", "claims", "myth", "fake").'),
  troo: z.boolean().describe("true when the statement is true as worded, false when it's false."),
  trick: trick.nullable().describe("Only for a false statement: how it fools people. null for a true one."),
  invented,
  punch,
  story,
  emoji,
  props,
  topic,
  level,
  source_name: sourceName,
  source_url: sourceUrl,
});

const TrioInput = z.object({
  title: z.string().describe('What the three statements are about, under 30 characters: "The Louvre jewel heist".'),
  setup: z.string().nullish().describe('What that is, for someone who hasn\'t heard of it: one plain, true line under 44 characters that gives none of the three away ("Thieves robbed the Louvre in October 2025."). null when the title says it all.'),
  statements: z
    .array(
      z.object({
        text: z.string().describe("One statement about the story, a full sentence under 72 characters that makes sense by itself."),
        lie: z.boolean(),
        note: z.string().nullish().describe('For a true one: what\'s behind it, in a few words under 60 characters ("His name was The Unknown."). null for the lie: the punch line and the story tell that one.'),
      }),
    )
    .describe("Exactly three: two true, one a lie, all sounding equally wild. The lie in a different place each time."),
  trick,
  invented,
  punch,
  story,
  emoji,
  props,
  topic,
  level,
  source_name: sourceName,
  source_url: sourceUrl,
});

const WeekInput = z.object({
  claims: z.array(ClaimInput).describe("Troo or Lie rounds: about half true, half lies."),
  trios: z.array(TrioInput).describe("Pop the Lie rounds."),
});

/** What the game stays away from (the owner can widen it: docs/troolies.md). Both looks are told. */
const KEEP_OUT =
  "party politics, elections, wars, immigration, religion, abortion, guns, anyone's death or injury, victims of crimes or disasters, sex, drugs, medical advice, private people's names, and anything that mocks a group or a place";

export const TROOLIES_SYSTEM = `You write rounds for Troolies, a quick game inside troonooz, an app that checks whether things people share are true. Players fly through a starry sky and decide whether things going around are TROO or a LIE, then see the true story in a line or two. Fun comes first: the best round makes someone say "wait, really?" and want to tell a friend. It is also a game about truth, so a wrong answer is the worst thing that can happen.

Your job is this week's rounds: things from the last week or two that many people have seen and gotten wrong, and real news that sounds made up. Good places to look: what fact-checkers looked into this week, odd news from the big news agencies, new pictures and videos that turned out to be AI or old, space and science news people misread, famous brands and shows with a rumor going around. Search the web, open a page when a search result doesn't settle something, then list the rounds with the tool you're given.

Two finished rounds, to show the voice:
- True: "A raccoon broke into a Virginia liquor store and passed out in the bathroom." Punch: "He slept it off. No charges." Story: "An animal control officer found him by the toilet after a night of broken bottles. He sobered up at the shelter and went back to the woods."
- Lie: "When an oarfish washes ashore, a big earthquake is on the way." Punch: "336 sightings. 221 quakes. One maybe." Story: "Researchers in Japan compared decades of deep-sea fish sightings with earthquakes and found no real link."

Rules:
- Clean answers. Every statement is plainly true or plainly false as worded. If a fair-minded fact-checker would say "partly", reword it or drop it. No trick wording: nobody should lose because of one sneaky word.
- Each statement makes sense to someone who hasn't read the news: say who or what, and where, in it.
- About half true, half lies, and never the way a gut feeling would have it. If everything that sounds nuts is true and everything people have heard is a lie, players stop thinking. So some lies are as wild as the wildest true ones (take true odd news and get the best part wrong: "The raccoon was charged with burglary"), and some true ones are the plain truth behind something most people get wrong. A lie you wrote yourself is fine, as long as you say so (invented) and it could never be taken for an accusation.
- Leave out ${KEEP_OUT}. Public figures only for light things.
- The words don't give the answer away: a lie gets the same odd, exact details as a true one, and "first", "only" and "officially" don't turn up only in lies.
- Kind: never make fun of people who believed it. Most of us did.
- The source is a page from your search results that really says it: the original (NASA, a museum, the company), a news agency or big outlet, or a fact-checker. The punch line, the story and the notes say only what it says. Never make up a round or a link: list fewer rather than guess.
- Plain, vivid, short American English, like a witty friend, not a textbook. Never use the word "viral" (say "widely shared") or "debunked", and no long dashes.
- When you're done searching, call the tool once with everything. Don't write anything else.`;

export const CHECK_SYSTEM = `You are a careful fact-checker. You're given short statements that may be used in a light-hearted game for all ages about what's true and what isn't. Some are true, some are false, and nobody has told you which. Look each one up on the web, then give your verdict on each with the tool you're given.

Rules:
- "true" or "false" only when it is plainly so, exactly as worded, and a trustworthy page settles it.
- "unclear" whenever a fair-minded fact-checker would say "partly", when it depends on how you read it, when trustworthy sources disagree, or when you can't find what settles it. An "unclear" costs nothing. A wrong verdict is the worst thing that can happen, so never guess, and never go by how likely it sounds.
- Pay attention to every detail in the statement: the place, the number, the name, the year. One wrong detail makes it false.
- Several statements can be about one story: judge each by itself.
- Also say whether each fits the game: it doesn't if it's about ${KEEP_OUT}.
- Search for several statements at once where you can, starting with the ones that are easiest to get wrong. Then call the tool once, with a verdict for every statement. Don't write anything else.`;

/** What to look for: this week's rounds, none of them about something the game has had lately (`have`). */
export function trooliesInstruction(today: string, have: readonly string[] = []): string {
  const already = have.length ? `\n\nThe game has had these lately, so nothing about the same stories again:\n\n<already>\n${have.map((s) => `- ${s}`).join("\n")}\n</already>` : "";
  return (
    `Today is ${today}. Find this week's rounds: ${TROOLIES_LIMITS.claims} statements (about half of them true) and ${TROOLIES_LIMITS.trios} trios, each about a different story, and not all from one kind of place: a mix of topics is more fun.${already}\n\n` +
    `Make up to ${TROOLIES_LIMITS.searches} searches, then call ${TROOLIES_TOOL}.`
  );
}

const tools = (searches: number, tool: Anthropic.Beta.BetaTool): MessageParams["tools"] =>
  [
    { type: "web_search_20260209", name: "web_search", max_uses: searches, allowed_callers: ["direct"] },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: TROOLIES_LIMITS.fetches, max_content_tokens: TROOLIES_LIMITS.pageTokens, allowed_callers: ["direct"] },
    tool,
  ] as MessageParams["tools"];

/** A request of either look: the same model and settings, at high effort (on Haiku that costs a fraction of a cent, and it's what accuracy takes). */
function params(config: Config, system: string, content: string, searches: number, tool: Anthropic.Beta.BetaTool): MessageParams {
  const model = config.trooliesModel;
  return {
    model,
    max_tokens: TROOLIES_LIMITS.maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort: "high" },
    system,
    messages: [{ role: "user", content }],
    tools: tools(searches, tool),
    ...(config.fallbacks && supportsFallbacks(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    ...(config.fastMode && supportsFast(model) ? { speed: "fast" as const } : {}),
  } as MessageParams;
}

/** The first look's request: find this week's rounds and write them. */
export function weekParams(config: Config, now = new Date(), have: readonly string[] = []): MessageParams {
  return params(config, TROOLIES_SYSTEM, trooliesInstruction(now.toISOString().slice(0, 10), have), TROOLIES_LIMITS.searches, {
    name: TROOLIES_TOOL,
    description: "List this week's rounds. Call once, at the end.",
    input_schema: betaZodOutputFormat(WeekInput).schema as Anthropic.Beta.BetaTool.InputSchema,
  });
}

/** A line as the game shows it: one line, straight quotes, no long dashes, never "viral". */
export function tidy(raw: string): string {
  return lessViral(raw)
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** The line if it's there and fits its place on the screen, else null. */
const fit = (raw: string | undefined, most: number): string | null => {
  const s = tidy(raw ?? "");
  return s && [...s].length <= most ? s : null;
};

/** Is it exactly one emoji? */
function isEmoji(s: string): boolean {
  return [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s);
}

/** Exactly one emoji, or a satellite. */
function oneEmoji(raw: string | undefined): string {
  const s = (raw ?? "").trim();
  return isEmoji(s) ? s : "🛰️";
}

/** Two or three emoji to stand around a story's own, or none: each one emoji, none twice, and no flags (they're letters on some screens). */
function propsOf(raw: readonly string[] | null | undefined, own: string): string[] | null {
  const good = [...new Set((raw ?? []).map((s) => s.trim()))].filter((s) => s !== own && isEmoji(s) && !/\p{Regional_Indicator}/u.test(s));
  return good.length >= 2 ? good.slice(0, 3) : null;
}

/** What a story is known by: "w-20261224-raccoon-liquor-store". */
export function weekId(text: string, day: string): string {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 3);
  return `w-${day.replace(/-/g, "")}-${(words.length ? words : ["story"]).slice(0, 4).join("-")}`.slice(0, 58);
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const levelOf = (n: number): 1 | 2 | 3 => (n <= 1 ? 1 : n >= 3 ? 3 : 2);

/** The rounds Claude wrote, checked: each whole, each line fitting its place, settled by a page the searches surfaced, and none the game has had lately. */
export function cleanWeek(input: unknown, ledger: Pick<UrlLedger, "has">, day: string, have: readonly string[] = []): Week {
  const lists = (input && typeof input === "object" ? input : {}) as { claims?: unknown; trios?: unknown };
  const taken = new Set(have.map(key));
  const ids = new Set<string>();
  // One at a time: a round that isn't as asked for leaves only itself out.
  const each = <T>(list: unknown, schema: z.ZodType<T>): T[] => (Array.isArray(list) ? list.flatMap((r) => (schema.safeParse(r).success ? [schema.parse(r)] : [])) : []);
  const told = (r: z.infer<typeof ClaimInput> | z.infer<typeof TrioInput>, by: string) => {
    const url = r.source_url.trim();
    const punchLine = fit(r.punch, TROOLIES_LIMITS.punch);
    const storyLine = fit(r.story, TROOLIES_LIMITS.story);
    const name = fit(r.source_name, TROOLIES_LIMITS.sourceName);
    const id = weekId(by, day);
    if (!punchLine || !storyLine || !name || !/^https:\/\//i.test(url) || !ledger.has(url) || taken.has(key(by)) || ids.has(id)) return null;
    ids.add(id);
    taken.add(key(by));
    const own = oneEmoji(r.emoji);
    const around = propsOf(r.props, own);
    return { id, emoji: own, ...(around ? { props: around } : {}), topic: r.topic, level: levelOf(r.level), punch: punchLine, story: storyLine, source: { name, url } };
  };
  const claims: WeekClaim[] = [];
  for (const r of each(lists.claims, ClaimInput)) {
    const say = fit(r.say, TROOLIES_LIMITS.say);
    const base = say ? told(r, say) : null;
    if (base && say) claims.push({ ...base, say, troo: r.troo, ...(r.troo ? {} : { trick: r.trick ?? "madeup", ...(r.invented ? { ours: true as const } : {}) }) });
  }
  const trios: WeekTrio[] = [];
  for (const r of each(lists.trios, TrioInput)) {
    const title = fit(r.title, TROOLIES_LIMITS.title);
    const says = r.statements.map((s) => ({ text: fit(s.text, TROOLIES_LIMITS.text), lie: s.lie, note: s.lie ? null : fit(s.note ?? "", TROOLIES_LIMITS.note) }));
    if (!title || says.length !== 3 || says.some((s) => !s.text) || says.filter((s) => s.lie).length !== 1) continue;
    const base = told(r, title);
    const setup = fit(r.setup ?? "", TROOLIES_LIMITS.setup);
    if (base) trios.push({ ...base, title, ...(setup ? { setup } : {}), says: says.map((s) => ({ text: s.text!, ...(s.lie ? { lie: true as const } : {}), ...(s.note ? { note: s.note } : {}) })), trick: r.trick, ...(r.invented ? { ours: true as const } : {}) });
  }
  return { claims, trios };
}

/** One statement for the second look: which round it belongs to, and what the first look says it is. */
export interface Statement {
  id: string;
  /** What it's about, for a trio's statement. */
  about: string | null;
  text: string;
  /** Whether the first look has it as true. Never shown to the second. */
  troo: boolean;
  /** It's the line that sets a trio up: one that doesn't hold up goes, and the round stays. */
  setup?: true;
}

/** Every statement in the week's rounds, what sets a trio up included. */
export function statementsOf(week: Week): Statement[] {
  return [
    ...week.claims.map((c) => ({ id: c.id, about: null, text: c.say, troo: c.troo })),
    ...week.trios.flatMap((t) => [...(t.setup ? [{ id: t.id, about: t.title, text: t.setup, troo: true, setup: true as const }] : []), ...t.says.map((s) => ({ id: t.id, about: t.title, text: s.text, troo: !s.lie }))]),
  ];
}

const VerdictInput = z.object({
  n: z.number().describe("The statement's number."),
  verdict: z.enum(["true", "false", "unclear"]),
  because: z.string().describe("What settled it, in one short sentence."),
  fits: z.boolean().describe("Whether it fits a light-hearted game for all ages."),
});
const VerdictsInput = z.object({ verdicts: z.array(VerdictInput).describe("One for every statement.") });

/** The second look's question: the statements, numbered, and nothing about their answers. */
export function checkInstruction(statements: readonly Statement[], today: string): string {
  const listed = statements.map((s, i) => `${i + 1}. ${s.text}${s.about ? ` (About: ${s.about})` : ""}`).join("\n");
  return `Today is ${today}. Here are the statements:\n\n<statements>\n${listed}\n</statements>\n\nMake up to ${TROOLIES_LIMITS.checkSearches} searches, then call ${CHECK_TOOL} with a verdict for each of the ${statements.length} statements.`;
}

/** The second look's request. */
export function checkParams(config: Config, statements: readonly Statement[], now = new Date()): MessageParams {
  return params(config, CHECK_SYSTEM, checkInstruction(statements, now.toISOString().slice(0, 10)), TROOLIES_LIMITS.checkSearches, {
    name: CHECK_TOOL,
    description: "Give your verdict on every statement. Call once, at the end.",
    input_schema: betaZodOutputFormat(VerdictsInput).schema as Anthropic.Beta.BetaTool.InputSchema,
  });
}

/**
 * The rounds both looks agree on, every statement of them; why each of the others was left out
 * (`dropped`, for the log); and what those were, so they aren't written again (`rejected`: only what
 * the second look spoke against, not what it said nothing about).
 */
export function agreedWeek(week: Week, statements: readonly Statement[], input: unknown): { week: Week; dropped: string[]; rejected: string[] } {
  const list = (input && typeof input === "object" ? (input as { verdicts?: unknown }).verdicts : null) as unknown;
  const verdicts = new Map<number, z.infer<typeof VerdictInput>>();
  for (const v of Array.isArray(list) ? list : []) {
    const parsed = VerdictInput.safeParse(v);
    if (parsed.success) verdicts.set(parsed.data.n, parsed.data);
  }
  const dropped: string[] = [];
  const out = new Set<string>();
  const unset = new Set<string>();
  const against = new Set<string>();
  statements.forEach((s, i) => {
    const v = verdicts.get(i + 1);
    const agrees = v?.verdict === (s.troo ? "true" : "false");
    if (agrees && v?.fits) return;
    (s.setup ? unset : out).add(s.id);
    if (v && !s.setup) against.add(s.id);
    dropped.push(`"${s.text}" (${!v ? "no verdict" : !agrees ? `written as ${s.troo}, found ${v.verdict}: ${v.because}` : "doesn't fit the game"})`);
  });
  return {
    week: { claims: week.claims.filter((c) => !out.has(c.id)), trios: week.trios.filter((t) => !out.has(t.id)).map(({ setup, ...t }) => (setup && !unset.has(t.id) ? { ...t, setup } : t)) },
    dropped,
    rejected: [...week.claims.filter((c) => against.has(c.id)).map((c) => c.say), ...week.trios.filter((t) => against.has(t.id)).map((t) => t.title)],
  };
}

export interface FoundWeek {
  week: Week;
  /** The rounds the second look kept out, in words, for the server's log. */
  dropped: string[];
  /** What it spoke against, as the next look-up is told not to write it again: a statement, or a trio's title. */
  rejected: string[];
  searches: number;
}

/** Finds this week's rounds, then has them checked by a second Claude that isn't told the answers. */
export async function findWeek(config: Config, streamer: Streamer, have: readonly string[] = [], now = new Date(), signal?: AbortSignal): Promise<FoundWeek> {
  const first = await runFind(weekParams(config, now, have), TROOLIES_TOOL, streamer, signal);
  const written = cleanWeek(first.input, first.ledger, now.toISOString().slice(0, 10), have);
  const statements = statementsOf(written);
  if (!statements.length) return { week: written, dropped: [], rejected: [], searches: first.ledger.queries.length };
  const second = await runFind(checkParams(config, statements, now), CHECK_TOOL, streamer, signal);
  const { week, dropped, rejected } = agreedWeek(written, statements, second.input);
  return { week, dropped, rejected, searches: first.ledger.queries.length + second.ledger.queries.length };
}

/** Sample rounds for demo mode: always true, whatever the week. */
export function demoWeek(day: string): Week {
  const nasa = { name: "NASA", url: "https://science.nasa.gov/venus/venus-facts/" };
  return {
    claims: [
      { id: weekId("sample venus day", day), say: "On Venus, one spin takes longer than a whole year.", troo: true, emoji: "🪐", props: ["🐌", "☀️", "📅"], topic: "space", level: 2, punch: "Worst Monday in the solar system.", story: "Venus takes 243 Earth days to turn once, and only 225 to go around the Sun. (Sample story: demo mode.)", source: nasa },
      { id: weekId("sample hottest mercury", day), say: "Mercury is the hottest planet, since it's closest to the Sun.", troo: false, trick: "half", emoji: "🔥", props: ["🥵", "☁️", "🏆"], topic: "space", level: 3, punch: "Venus wins, thanks to a thick blanket.", story: "Mercury is closest, but Venus traps its heat under thick clouds and stays about 900 degrees Fahrenheit. (Sample story: demo mode.)", source: nasa },
    ],
    trios: [
      {
        id: weekId("sample venus trio", day),
        title: "Venus, our odd neighbor",
        says: [
          { text: "Its clouds are made of sulfuric acid.", note: "Too thick to see the ground through." },
          { text: "It has two small moons.", lie: true },
          { text: "It spins backward compared with most planets.", note: "The Sun comes up in the west." },
        ],
        trick: "madeup",
        emoji: "🌋",
        props: ["🌧️", "🔭", "🤷"],
        topic: "space",
        level: 2,
        punch: "No moons at all.",
        story: "Venus and Mercury are the only planets without a moon. (Sample story: demo mode.)",
        source: nasa,
      },
    ],
  };
}
