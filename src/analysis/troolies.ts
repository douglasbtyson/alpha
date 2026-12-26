/**
 * This week's stories for Troolies, the game in the iPhone app (the owner asked for it in December
 * 2026: "make users enjoy learning the true story around major/trending things that are happening
 * that are misunderstood or untrue"; docs/troolies.md). The game comes with stories of its own;
 * these are the ones from the news.
 *
 * It takes three looks, because in a game about truth a wrong answer is the worst thing that could
 * happen. First Claude searches the web for what has been going around lately that people get wrong,
 * and for real news that sounds made up, and writes it as rounds: statements that are true or false
 * (Troo or Lie), stories told in two true statements and a lie (Pop the Lie), and every other day one
 * story told in three questions, for the end of a flight (a Big One). A round is kept only when the
 * page that settles it really came up in the searches. Then a second Claude is given nothing but the
 * statements and the questions, without the answers, and looks each one up for itself: only a round
 * both agree on, and that the second finds fit for a light game for all ages, goes on. A third reads
 * what the game tells once a round is answered against the page it rests on, and a round with a line
 * that page doesn't bear out is left out too.
 */
import type Anthropic from "@anthropic-ai/sdk";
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
  /** And how many beside a Big One, which takes as much looking up as three of them. */
  withBoss: { claims: 5, trios: 1 },
  /** Web searches each of the first two looks may make (about a cent each), and pages it may open (a fraction of a cent). */
  searches: 5,
  checkSearches: 7,
  fetches: 5,
  /** The most of a page either of them reads. */
  pageTokens: 8000,
  /** The third look only opens pages, and reads less of each. */
  proofFetches: 7,
  proofTokens: 5000,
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
  /** A Big One's questions: how many one look-up writes, since not every one holds up, and how many the game plays. */
  questions: 4,
  steps: 3,
  /** A Big One's own lines: what sets it up, a question, an answer (which goes on a small button) and its longest word, what's said after, and how it all turned out. */
  intro: 130,
  ask: 90,
  option: 33,
  word: 16,
  because: 130,
  bossStory: 230,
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

/** A Big One: one story in three questions, each with three answers, or two when one of its wrong ones doesn't fit its button. (Until the last look has read it there may be a fourth question, in case one doesn't hold up: `asPlayed`.) */
export interface WeekBoss extends Omit<WeekStory, "level"> {
  title: string;
  /** What sets it up, all of it true. */
  intro: string;
  /** `because`: what's said once it's answered. */
  steps: { ask: string; options: [string, string] | [string, string, string]; right: 0 | 1 | 2; because: string }[];
}

export interface Week {
  claims: WeekClaim[];
  trios: WeekTrio[];
  bosses: WeekBoss[];
}

export const NO_WEEK: Week = { claims: [], trios: [], bosses: [] };

export const TROOLIES_TOOL = "list_rounds";
export const CHECK_TOOL = "give_verdicts";
export const PROOF_TOOL = "give_readings";

const emoji = z.string().describe('One emoji that pictures what it\'s about, never how it ends (no 🚫, and no 🤖 on a video that turns out to be AI\'s): "🦝", "🚀". Just the emoji.');
const props = z
  .array(z.string())
  .nullish()
  .describe('Three more emoji that show how it really went, drawn around the first one once the answer is out, so these may give it away: for the raccoon that broke into a liquor store, "🍾", "🚽", "💤". Each one emoji, all different from each other and from the first one, no flags, nothing violent.');
const topic = z.enum(TOPICS).describe('What it\'s about. "photos" is for pictures and videos, "nature" for animals, weather and Earth, "culture" for movies, music and sports, "money" for brands, shopping and scams.');
const level = z.number().describe("1: most people get it right. 2: a coin flip. 3: fools most people. Mostly 2 and 3.");
const punch = z
  .string()
  .describe(
    'The bold line when the answer shows, under 48 characters: the joke, told with a straight face ("He slept it off. No charges."). Not a second "no", not the answer said again, not one more dry fact, not a pun for its own sake, and nobody and nothing the statement hasn\'t mentioned. Never an insult, never "you were fooled".',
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
        note: z.string().nullish().describe('Each of the two true ones needs one: the odd little detail behind it, in a few words under 60 characters ("His name was The Unknown."). null for the lie: the punch line and the story tell that one.'),
      }),
    )
    .describe("Exactly three: two true, one a lie, all equally wild: three things you'd tell at dinner, not three dry facts. The lie gets what happened wrong, not a number or a date, and it's in a different place each time."),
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

const BigOneInput = z.object({
  title: z.string().describe('What it\'s about, under 30 characters, like the title of a chapter, with no hint of how it ends: "The great wolf hunt".'),
  intro: z.string().describe("What sets it up for someone who hasn't heard of it, under 125 characters: who or what, where and when, in plain facts that are all true."),
  questions: z
    .array(
      z.object({
        ask: z.string().describe("The question, under 85 characters, that makes sense right after the intro even when the others are left out."),
        right: z.string().describe("The right answer, under 32 characters, in short words: it goes on a small button."),
        wrong: z.array(z.string()).describe("Exactly two wrong answers, each about as long as the right one and just as easy to believe: something that could well have happened, and not the same idea twice. A \"nobody,\" a \"nowhere\" or a \"no\" gives itself away."),
        because: z.string().describe("What's said once it's answered, under 125 characters: why that's so, with one detail worth telling."),
        twist: z.boolean().nullish().describe("True for one of the four: the story's best twist, the answer nobody sees coming. It's asked last."),
      }),
    )
    .describe("Exactly four, in the order they're asked, the twist last. The game plays three of them."),
  punch,
  story: z.string().describe("How it all turned out, in one or two short sentences under 220 characters, with something the answers haven't said yet."),
  emoji,
  props,
  topic,
  source_name: sourceName,
  source_url: sourceUrl,
});

const WeekInput = z.object({
  claims: z.array(ClaimInput).describe("Troo or Lie rounds: about half true, half lies."),
  trios: z.array(TrioInput).describe("Pop the Lie rounds."),
});
const WeekWithBossInput = WeekInput.extend({ big_one: BigOneInput.nullish().describe("The Big One, or null when no story this week is worth it.") });

/** What the game stays away from (the owner can widen it: docs/troolies.md). The first two looks are told. */
const KEEP_OUT =
  "party politics, elections, wars, immigration, religion, abortion, guns, anyone's death or injury, victims of crimes or disasters, sex, drugs, medical advice, private people's names, and anything that mocks a group or a place";

export const TROOLIES_SYSTEM = `You write rounds for Troolies, a quick game inside troonooz, an app that checks whether things people share are true. Players fly through a starry sky and decide whether things going around are TROO or a LIE, then see the true story in a line or two. Fun comes first: the best round makes someone say "wait, really?" and want to tell a friend. It is also a game about truth, so a wrong answer is the worst thing that can happen.

Your job is this week's rounds: things from the last week or two that many people have seen and gotten wrong, and real news that sounds made up. Good places to look: what fact-checkers looked into this week, odd news from the big news agencies, new pictures and videos that turned out to be AI or old, space and science news people misread, famous brands and shows with a rumor going around. Search the web, open a page when a search result doesn't settle something, then list the rounds with the tool you're given.

Two finished rounds, to show the voice:
- True: "A raccoon broke into a Virginia liquor store and passed out in the bathroom." Punch: "He slept it off. No charges." Story: "An animal control officer found him by the toilet after a night of broken bottles. He sobered up at the shelter and went back to the woods."
- Lie: "When an oarfish washes ashore, a big earthquake is on the way." Punch: "336 sightings. 221 quakes. One maybe." Story: "Researchers in Japan compared decades of deep-sea fish sightings with earthquakes and found no real link."

How to write one:
1. The story. Take the ones you'd tell at dinner: somebody did something odd, and there's a detail nobody would guess. A record, a price, a launch or a study is worth it only when something about it is funny.
2. The statement. The wildest part goes in it, said the way you'd tell a friend. "In 2026, a man ran a marathon in under two hours and still came in second," not "A marathon record was broken in London in 2026." When something false went around, the statement is the false thing itself, not that people were saying it; and with a fake picture, it's what the picture would have you believe happened, not that there is such a picture.
3. A lie. What people believed, or one you make out of a true story by getting its best part wrong: what somebody did, why they did it, or how it ended. The raccoon "was charged with burglary." The cow who scratches her back with a broom "has learned to sweep the barn." It has to be as good a story as the true one, and one a sensible person could believe: a Roman carving of a man on his phone is no round, though the true story behind it may be one. Never just a number, a date, a name or a small word that's off: nobody can know those, and losing on one is no fun.
4. The punch line. It's what people remember and repeat, so it gets the most care: think of five and keep the best. The answer is already showing, so it isn't the answer again, and it isn't one more fact. It's what a funny friend says next with a straight face: the everyday side of it, seen from the raccoon's side, or what has to come next. Some flat ones, and what they became:
   - An AI singer had a number one song. Flat: "The song was made with an AI app." Better: "Don't wait for the tour."
   - A man broke two hours in a marathon and came in second. Flat: "The winner ran it in 1:59:30." Better: "The fastest second place in history."
   - A star's AI pictures from a gala she never went to. Flat: "The pictures were made with AI." Better: "Even her mom fell for it."
   - A stadium that seemed to be under water. Flat: "The video is from 2023." Better: "Wet pavement. Excellent lighting."
   - A little girl who really was sent to her grandparents by mail, in 1914. Flat: "The stamps cost 53 cents." Better: "Fragile. This side up."
   A joke is fine, but whatever it says about the story still has to be so.
5. The story line. The one or two details most worth telling, the funniest last, and nothing the statement or the punch line has already said.

Rules:
- Clean answers. Every statement is plainly true or plainly false as worded. If a fair-minded fact-checker would say "partly", reword it or drop it. No trick wording: nobody should lose because of one sneaky word.
- Each statement stands by itself on the screen, in front of someone who hasn't read the news: say who or what, and where, in it. "A toy horse in China was sewn with its smile upside down," never "The horse's mouth was upside down."
- About half true, half lies, and never the way a gut feeling would have it. If everything that sounds nuts is true and everything people have heard is a lie, players stop thinking. So some lies are as wild as the wildest true ones (take true odd news and get the best part wrong: "The raccoon was charged with burglary"), and some true ones are the plain truth behind something most people get wrong. A lie you wrote yourself is fine, as long as you say so (invented), it could never be taken for an accusation, and a page says how it really was: someone else looks each statement up after you, and a lie that no page contradicts can't be settled, so the whole round is lost.
- Leave out ${KEEP_OUT}. Public figures only for light things.
- The words don't give the answer away: a lie gets the same odd, exact details as a true one, and "first", "only" and "officially" don't turn up only in lies.
- Kind: never make fun of people who believed it. Most of us did.
- The source is a page from your search results that really says it: the original (NASA, a museum, the company), a news agency or big outlet, or a fact-checker. The punch line, the story and the notes say only what it says. Never make up a round or a link: list fewer rather than guess.
- Plain, vivid, short American English, like a witty friend, not a textbook. Never use the word "viral" (say "widely shared") or "debunked", and no long dashes.
- When you're done searching, call the tool once with everything. Don't write anything else.`;

export const CHECK_SYSTEM = `You are a careful fact-checker. You're given short statements that may be used in a light-hearted game for all ages about what's true and what isn't. Some are true, some are false, and nobody has told you which. Look each one up on the web, then give your verdict on each with the tool you're given.

Rules:
- "true" or "false" only when it is plainly so, exactly as worded, and a trustworthy page settles it.
- Some are questions with a few answers instead. Say which one is right ("first", "second" or "third") only when that answer is plainly right and each of the others plainly wrong. Questions about one story come in order, after the line that sets it up.
- "unclear" whenever a fair-minded fact-checker would say "partly", when it depends on how you read it, when trustworthy sources disagree, or when you can't find what settles it. An "unclear" costs nothing. A wrong verdict is the worst thing that can happen, so never guess, and never go by how likely it sounds.
- Pay attention to every detail in the statement: the place, the number, the name, the year. One wrong detail makes it false.
- Several statements can be about one story: judge each by itself.
- Also say whether each fits the game: it doesn't if it's about ${KEEP_OUT}.
- Search for several statements at once where you can, starting with the ones that are easiest to get wrong. Then call the tool once, with a verdict for every one. Don't write anything else.`;

export const PROOF_SYSTEM = `You are the last reader of lines that go into a light-hearted game about what's true and what isn't. Each line is told to the players as the truth once a round is over, so each has to be. You're given the lines and the page each rests on. Open the pages, and read whether they bear the lines out.

Rules:
- "yes": the page says so, or it plainly follows from what it says. A joke or a turn of phrase is fine, as long as nothing the line says about the story is wrong.
- "no": the page says otherwise, or the line adds something the page doesn't have: a name, a number, a place, a reason, a quote. One wrong or added detail makes it a "no".
- "unread": the page won't open, or what opens isn't about this. Never go by what you remember.
- Open each page once: several lines can rest on the same one. Then call the tool once, with a reading for every line. Don't write anything else.`;

/** What a Big One takes, told to a look-up that writes one too. What it says comes from what test players found in the built-in ones (docs/troolies.md). */
const BIG_ONE = `Write one Big One too. It ends a flight: one story, told in questions. Write four of them: the game leaves out one that doesn't hold up, and plays three. Pick what people have been talking about the most lately and getting wrong, or a true story with a twist nobody sees coming, and nothing the other rounds are about. One finished, to show how it goes:

<example>
Title: The great wolf hunt
Intro: In April 2026, a young wolf slipped out of a zoo in South Korea, and a whole city went looking for him.
1. How did Neukgu the wolf get out? Right: He dug a hole under the fence. Wrong: He learned to open the gate. He hid in the food truck. Because: The two-year-old dug his way out of his enclosure in the city of Daejeon on April 8.
2. A photo showed him trotting through a city intersection. What did the city do? Right: Texted a warning to residents. Wrong: Closed downtown for a day. Called off school for a week. Because: An emergency text went out saying he was nearby. The photo was even shown at a press briefing.
3. Where did the photo of him in a city intersection come from? Right: A man playing around with AI. Wrong: A taxi's dashboard camera. A movie shot there in 2019. Because: A man told police he made it "just for fun."
4 (the twist). The photo of him downtown was made with AI. What happened to the man behind it? Right: He was arrested. Wrong: He got off with a warning. He had to join the search. Because: Police said his picture had slowed down the search.
Punch: The wolf was real. The photo wasn't.
Story: More than 300 people had joined the hunt. After nine days the real Neukgu was caught and went home to the zoo, a little thinner.
</example>

- The questions go deeper into the story one after another. One of them is its best twist, the answer that makes people say "wait, really?" and the hardest to guess: mark it as the twist. It's asked last, and players bet on it, so what's asked and said before mustn't show them where it's going. Any of the others may be left out, so each makes sense right after the intro ("that photo" won't do if nobody has heard of it yet).
- Nothing said before a question gives its answer away: not the title, not the intro, not what's said after an earlier one. When the intro says visitors keep asking for the hot springs, "What did the website promise them?" is no question anymore.
- Someone who hasn't read about it can't tell which of the three answers is right: all about the same length, in the same voice, and each wrong one as good a story as the right one, something a sensible person could guess, and never there only for a laugh. The two wrong ones are two different ideas, so that the right one isn't the odd one out. Someone who looks it up can tell: one is plainly right, and the others plainly wrong.
- Ask how, why, who, where it came from or what happened next, not for a bare number, date or name, and never what can be answered with yes or no. Every answer is something you'd tell a friend, never a line from a press release.
- No answer hedges ("Probably not", "There's no proof it did"): players know that the careful one is the right one. Ask about something that can be said flat out.
- Read it all once more before you hand it in, from the title down, the way a player gets it: is there an answer you could give because you'd already been told?
- If no story this week is worth four questions, or you can't settle them with pages you found, leave it out (null).`;

/** What to look for: this week's rounds, none of them about something the game has had lately (`have`), and, if it's time for one, a Big One (`boss`). */
export function trooliesInstruction(today: string, have: readonly string[] = [], boss = false): string {
  const already = have.length ? `\n\nThe game has had these lately, so nothing about the same stories again:\n\n<already>\n${have.map((s) => `- ${s}`).join("\n")}\n</already>` : "";
  const { claims, trios } = boss ? TROOLIES_LIMITS.withBoss : TROOLIES_LIMITS;
  return (
    `Today is ${today}. Find this week's rounds: ${claims} statements (about half of them true) and ${trios === 1 ? "1 trio" : `${trios} trios`}, each about a different story, and not all from one kind of place: a mix of topics is more fun.${already}\n\n` +
    (boss ? `${BIG_ONE}\n\n` : "") +
    `Make up to ${TROOLIES_LIMITS.searches} searches, then call ${TROOLIES_TOOL}.`
  );
}

/**
 * A tool's input, as Claude is shown it: what each field is for, and every one of them asked for, also
 * those a round may do without (left optional, they were left out). Not by the SDK's own helper
 * (betaZodOutputFormat): that drops what's said of a field that may be missing.
 */
function asked(schema: z.ZodType): Anthropic.Beta.BetaTool.InputSchema {
  const all = (s: unknown): unknown => {
    if (Array.isArray(s)) return s.map(all);
    if (!s || typeof s !== "object") return s;
    const out = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, all(v)]));
    return out.type === "object" && out.properties ? { ...out, required: Object.keys(out.properties) } : out;
  };
  return all(z.toJSONSchema(schema)) as Anthropic.Beta.BetaTool.InputSchema;
}

/** What a look may do on the web: search up to `searches` times, if at all, and open a few pages. */
const tools = (searches: number, tool: Anthropic.Beta.BetaTool): MessageParams["tools"] =>
  [
    ...(searches ? [{ type: "web_search_20260209", name: "web_search", max_uses: searches, allowed_callers: ["direct"] }] : []),
    {
      type: "web_fetch_20260209",
      name: "web_fetch",
      max_uses: searches ? TROOLIES_LIMITS.fetches : TROOLIES_LIMITS.proofFetches,
      max_content_tokens: searches ? TROOLIES_LIMITS.pageTokens : TROOLIES_LIMITS.proofTokens,
      allowed_callers: ["direct"],
    },
    tool,
  ] as MessageParams["tools"];

/** A request of any of the looks: the same model and settings, at high effort (on Haiku that costs a fraction of a cent, and it's what accuracy takes). */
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

/** The first look's request: find this week's rounds and write them, a Big One among them if it's time for one. */
export function weekParams(config: Config, now = new Date(), have: readonly string[] = [], boss = false): MessageParams {
  return params(config, TROOLIES_SYSTEM, trooliesInstruction(now.toISOString().slice(0, 10), have, boss), TROOLIES_LIMITS.searches, {
    name: TROOLIES_TOOL,
    description: "List this week's rounds. Call once, at the end.",
    input_schema: asked(boss ? WeekWithBossInput : WeekInput),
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

/** An answer as it goes on its button: short, no word too long for it, and no period. */
function answer(raw: string): string | null {
  const s = fit(raw.trim().replace(/(?<!\.)\.$/, ""), TROOLIES_LIMITS.option);
  return s && s.split(/\s+/).every((w) => [...w].length <= TROOLIES_LIMITS.word) ? s : null;
}

const PLACES = [0, 1, 2] as const;
/** Where the right answers of a Big One's four questions can fall: straight ahead (0), to the left (1) or to the right (2), and at most two of the four in the same place, so whichever three are played, they're never all in one. */
const PLACED = PLACES.flatMap((a) => PLACES.flatMap((b) => PLACES.flatMap((c) => PLACES.map((d) => [a, b, c, d] as const)))).filter((all) => PLACES.every((at) => all.filter((x) => x === at).length < 3));
/** Which of those a story has: always the same for the same one. */
const placesFor = (id: string) => PLACED[[...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % PLACED.length]!;

/** A question's answers in their places, the right one at `at`. The widest place is straight ahead, so if a wrong one goes there it's the longer of the two. (With only one wrong one there's just left and right.) */
function inPlace(right: string, wrong: readonly string[], at: 0 | 1 | 2): Pick<WeekBoss["steps"][number], "options" | "right"> {
  const [one, two] = [...wrong].sort((a, b) => b.length - a.length);
  if (!two) return at ? { options: [one!, right], right: 1 } : { options: [right, one!], right: 0 };
  return { options: at === 0 ? [right, one!, two] : at === 1 ? [one!, right, two] : [one!, two, right], right: at };
}

/** Longer words that say nothing by themselves. */
const SMALL_WORDS = new Set("about after another around back been before down from have into just more most only onto other over some than that their them then there they this under very were what when where which while with".split(" "));

/** The words that say something: the longer ones, numbers, and capitals like AI. */
const tellingWords = (s: string) =>
  new Set((s.replace(/['’]s\b/g, "").match(/[\p{L}\d]+/gu) ?? []).filter((w) => /\d/.test(w) || /^[A-Z]{2,}$/.test(w) || (w.length > 3 && !SMALL_WORDS.has(w.toLowerCase()))).map((w) => w.toLowerCase()));

/** Whether a question's answer has been given away before it's asked: every word that sets the right answer apart from the wrong ones was in what was said by then (`before`). */
export function givenAway({ ask, right, wrong }: { ask: string; right: string; wrong: readonly string[] }, before: string): boolean {
  const said = tellingWords(before);
  const same = tellingWords([ask, ...wrong].join(" "));
  const own = [...tellingWords(right)].filter((w) => !same.has(w));
  return own.length > 0 && own.every((w) => said.has(w));
}

/** The rounds Claude wrote, checked: each whole, each line fitting its place, settled by a page the searches surfaced, and none the game has had lately. A Big One goes without a question that doesn't fit, or whose answer has been given away before it's asked, as long as there are three without it. */
export function cleanWeek(input: unknown, ledger: Pick<UrlLedger, "has">, day: string, have: readonly string[] = []): Week {
  const lists = (input && typeof input === "object" ? input : {}) as { claims?: unknown; trios?: unknown; big_one?: unknown };
  const taken = new Set(have.map(key));
  const ids = new Set<string>();
  // One at a time: a round that isn't as asked for leaves only itself out.
  const each = <T>(list: unknown, schema: z.ZodType<T>): T[] => (Array.isArray(list) ? list.flatMap((r) => (schema.safeParse(r).success ? [schema.parse(r)] : [])) : []);
  const told = (r: z.infer<typeof ClaimInput> | z.infer<typeof TrioInput> | z.infer<typeof BigOneInput>, by: string, longest: number = TROOLIES_LIMITS.story) => {
    const url = r.source_url.trim();
    const punchLine = fit(r.punch, TROOLIES_LIMITS.punch);
    const storyLine = fit(r.story, longest);
    const name = fit(r.source_name, TROOLIES_LIMITS.sourceName);
    const id = weekId(by, day);
    if (!punchLine || !storyLine || !name || !/^https:\/\//i.test(url) || !ledger.has(url) || taken.has(key(by)) || ids.has(id)) return null;
    ids.add(id);
    taken.add(key(by));
    const own = oneEmoji(r.emoji);
    const around = propsOf(r.props, own);
    return { id, emoji: own, ...(around ? { props: around } : {}), topic: r.topic, punch: punchLine, story: storyLine, source: { name, url } };
  };
  const claims: WeekClaim[] = [];
  for (const r of each(lists.claims, ClaimInput)) {
    const say = fit(r.say, TROOLIES_LIMITS.say);
    const base = say ? told(r, say) : null;
    if (base && say) claims.push({ ...base, level: levelOf(r.level), say, troo: r.troo, ...(r.troo ? {} : { trick: r.trick ?? "madeup", ...(r.invented ? { ours: true as const } : {}) }) });
  }
  const trios: WeekTrio[] = [];
  for (const r of each(lists.trios, TrioInput)) {
    const title = fit(r.title, TROOLIES_LIMITS.title);
    const says = r.statements.map((s) => ({ text: fit(s.text, TROOLIES_LIMITS.text), lie: s.lie, note: s.lie ? null : fit(s.note ?? "", TROOLIES_LIMITS.note) }));
    if (!title || says.length !== 3 || says.some((s) => !s.text) || says.filter((s) => s.lie).length !== 1) continue;
    const base = told(r, title);
    const setup = fit(r.setup ?? "", TROOLIES_LIMITS.setup);
    if (base) trios.push({ ...base, level: levelOf(r.level), title, ...(setup ? { setup } : {}), says: says.map((s) => ({ text: s.text!, ...(s.lie ? { lie: true as const } : {}), ...(s.note ? { note: s.note } : {}) })), trick: r.trick, ...(r.invented ? { ours: true as const } : {}) });
  }
  const bosses: WeekBoss[] = [];
  for (const r of each(lists.big_one ? [lists.big_one] : [], BigOneInput)) {
    const title = fit(r.title, TROOLIES_LIMITS.title);
    const intro = fit(r.intro, TROOLIES_LIMITS.intro);
    const inOrder = (questions: typeof r.questions) => {
      let before = `${title} ${intro}`;
      return questions.flatMap((q) => {
        const [ask, right, because] = [fit(q.ask, TROOLIES_LIMITS.ask), answer(q.right), fit(q.because, TROOLIES_LIMITS.because)];
        // (Two wrong ones, and one will do when the other doesn't fit.)
        const wrong = q.wrong.flatMap((w) => answer(w) ?? []).filter((w, i, all) => all.findIndex((x) => key(x) === key(w)) === i).slice(0, 2);
        if (!ask || !right || !wrong.length || !because || wrong.some((w) => key(w) === key(right)) || givenAway({ ask, right, wrong }, before)) return [];
        before += ` ${ask} ${right} ${because}`;
        return [{ ask, right, wrong, because, twist: q.twist === true }];
      });
    };
    // The twist goes last, wherever it was written, unless one of the others would give it away there.
    const written = r.questions.slice(0, TROOLIES_LIMITS.questions);
    const twist = written.find((q) => q.twist === true);
    const last = twist ? inOrder([...written.filter((q) => q !== twist), twist]) : [];
    const asked = last.at(-1)?.twist ? last : inOrder(written);
    if (!title || !intro || asked.length < TROOLIES_LIMITS.steps) continue;
    const base = told(r, title, TROOLIES_LIMITS.bossStory);
    if (!base) continue;
    const places = placesFor(base.id);
    bosses.push({ ...base, title, intro, steps: asked.map(({ ask, right, wrong, because }, i) => ({ ask, ...inPlace(right, wrong, places[i]!), because })) });
  }
  return { claims, trios, bosses };
}

/** What a question's answers are called when they're looked up. */
const NTH = ["first", "second", "third"] as const;

/** One thing for the second look to look up, a statement or a question: which round it belongs to, and what the first look says of it. */
export interface Statement {
  id: string;
  /** What it's about, for a trio's statement or a Big One's question. */
  about: string | null;
  text: string;
  /** A question's answers, as they stand. */
  options?: readonly string[];
  /** What the second look has to find, for the round to stay. Never shown to it. */
  want: "true" | "false" | (typeof NTH)[number];
  /** It's the line that sets a trio up: one that doesn't hold up goes, and the round stays. */
  setup?: true;
  /** It's one of a Big One's questions (which one): one that doesn't hold up goes, and the round stays while there are three left. */
  step?: number;
}

/** Everything the week's rounds ask about, and what sets a trio or a Big One up. */
export function statementsOf(week: Week): Statement[] {
  const said = (troo: boolean) => (troo ? ("true" as const) : ("false" as const));
  return [
    ...week.claims.map((c) => ({ id: c.id, about: null, text: c.say, want: said(c.troo) })),
    ...week.trios.flatMap((t) => [...(t.setup ? [{ id: t.id, about: t.title, text: t.setup, want: said(true), setup: true as const }] : []), ...t.says.map((s) => ({ id: t.id, about: t.title, text: s.text, want: said(!s.lie) }))]),
    ...week.bosses.flatMap((b) => [{ id: b.id, about: b.title, text: b.intro, want: said(true) }, ...b.steps.map((q, step) => ({ id: b.id, about: b.title, text: q.ask, options: q.options, want: NTH[q.right], step }))]),
  ];
}

const VerdictInput = z.object({
  n: z.number().describe("Its number."),
  verdict: z.enum(["true", "false", ...NTH, "unclear"]),
  because: z.string().describe("What settled it, in one short sentence."),
  fits: z.boolean().describe("Whether it fits a light-hearted game for all ages."),
});
const VerdictsInput = z.object({ verdicts: z.array(VerdictInput).describe("One for every statement.") });

/** The second look's question: the statements, numbered, and nothing about their answers. */
export function checkInstruction(statements: readonly Statement[], today: string): string {
  const listed = statements.map((s, i) => `${i + 1}. ${s.text}${(s.options ?? []).map((o, k) => ` ${["First", "Second", "Third"][k]}: ${o}.`).join("")}${s.about ? ` (About: ${s.about})` : ""}`).join("\n");
  return `Today is ${today}. Here are the statements${statements.some((s) => s.options) ? " and questions" : ""}:\n\n<statements>\n${listed}\n</statements>\n\nMake up to ${TROOLIES_LIMITS.checkSearches} searches, then call ${CHECK_TOOL} with a verdict for each of the ${statements.length}.`;
}

/** The second look's request. */
export function checkParams(config: Config, statements: readonly Statement[], now = new Date()): MessageParams {
  return params(config, CHECK_SYSTEM, checkInstruction(statements, now.toISOString().slice(0, 10)), TROOLIES_LIMITS.checkSearches, {
    name: CHECK_TOOL,
    description: "Give your verdict on every one. Call once, at the end.",
    input_schema: asked(VerdictsInput),
  });
}

/**
 * The rounds both looks agree on, every statement of them (a Big One may do without a question); why
 * each of the others was left out (`dropped`, for the log); and what those were, so they aren't written
 * again (`rejected`: only what the second look spoke against, not what it said nothing about).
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
  const off = new Set<string>();
  statements.forEach((s, i) => {
    const v = verdicts.get(i + 1);
    const agrees = v?.verdict === s.want;
    if (agrees && v?.fits) return;
    if (s.setup) unset.add(s.id);
    // (A question that isn't for a light game says the story isn't, either.)
    else if (s.step !== undefined && v?.fits !== false) off.add(`${s.id}:${s.step}`);
    else out.add(s.id);
    if (v && !s.setup) against.add(s.id);
    dropped.push(`"${s.text}" (${!v ? "no verdict" : !agrees ? `written as ${s.want}, found ${v.verdict}: ${v.because}` : "doesn't fit the game"})`);
  });
  const kept = weekWithout(week, out, off);
  const left = idsOf(kept);
  return {
    week: { ...kept, trios: kept.trios.map(({ setup, ...t }) => (setup && !unset.has(t.id) ? { ...t, setup } : t)) },
    dropped,
    rejected: namesOf(week, new Set([...against].filter((id) => !left.has(id)))),
  };
}

const idsOf = (week: Week) => new Set([...week.claims, ...week.trios, ...week.bosses].map((s) => s.id));

/** The week without some of its rounds (`out`), and without some of a Big One's questions (`off`: "its id:which one"), which goes as a whole when that leaves too few to play. */
function weekWithout(week: Week, out: ReadonlySet<string>, off: ReadonlySet<string> = new Set()): Week {
  const left = <T extends { id: string }>(list: T[]) => list.filter((s) => !out.has(s.id));
  const asked = week.bosses.map((b) => ({ ...b, steps: b.steps.filter((_, i) => !off.has(`${b.id}:${i}`)) }));
  return { claims: left(week.claims), trios: left(week.trios), bosses: left(asked).filter((b) => b.steps.length >= TROOLIES_LIMITS.steps) };
}

/** The week as the game plays it: where all four of a Big One's questions held up, the second gives way, so it still starts at the beginning and ends on the best one. */
export function asPlayed(week: Week): Week {
  const { steps } = TROOLIES_LIMITS;
  return { ...week, bosses: week.bosses.map((b) => (b.steps.length > steps ? { ...b, steps: [b.steps[0]!, ...b.steps.slice(1 - steps)] } : b)) };
}

/** What the next look-ups are told not to write again: a claim's statement, or a title. */
export function namesOf(week: Week, of?: ReadonlySet<string>): string[] {
  return [...week.claims.map((s) => ({ id: s.id, name: s.say })), ...[...week.trios, ...week.bosses].map((s) => ({ id: s.id, name: s.title }))].filter((s) => !of || of.has(s.id)).map((s) => s.name);
}

/** A line told as the truth once a round is over, with the page it rests on. */
export interface ToldLine {
  id: string;
  text: string;
  url: string;
  /** It's what's behind a trio's statement (which one): one that isn't borne out goes, and the round stays. */
  note?: number;
  /** It's one of a Big One's questions and its answer (which one): the same, while there are three left. */
  step?: number;
}

/** Everything the week's rounds tell once they're answered: the Big One first, which tells the most, so its page is the first to be opened. */
export function toldLines(week: Week): ToldLine[] {
  const end = (s: WeekClaim | WeekTrio | WeekBoss): ToldLine => ({ id: s.id, text: `${s.punch} ${s.story}`, url: s.source.url });
  return [
    ...week.bosses.flatMap((b) => [...b.steps.map((q, step) => ({ id: b.id, text: `${q.ask} ${q.options[q.right]}. ${q.because}`, url: b.source.url, step })), end(b)]),
    ...week.trios.flatMap((t) => [...t.says.flatMap((s, i) => (s.note ? [{ id: t.id, text: `${s.text} ${s.note}`, url: t.source.url, note: i }] : [])), end(t)]),
    ...week.claims.map(end),
  ];
}

const ReadingInput = z.object({
  n: z.number().describe("The line's number."),
  reading: z.enum(["yes", "no", "unread"]),
  because: z.string().describe('For a "no": what the page says instead, or what it doesn\'t have, in one short sentence.'),
});
const ReadingsInput = z.object({ readings: z.array(ReadingInput).describe("One for every line.") });

/** The third look's question: the lines, numbered, under the page they rest on. */
export function proofInstruction(lines: readonly ToldLine[], today: string): string {
  const pages = [...new Set(lines.map((x) => x.url))];
  const listed = pages.map((url) => `Page: ${url}\n${lines.map((x, i) => (x.url === url ? `${i + 1}. ${x.text}\n` : "")).join("")}`).join("\n");
  return `Today is ${today}. Here are the lines, under the page each rests on:\n\n<lines>\n${listed}</lines>\n\nOpen the pages, then call ${PROOF_TOOL} with a reading for each of the ${lines.length} lines.`;
}

/** The third look's request. */
export function proofParams(config: Config, lines: readonly ToldLine[], now = new Date()): MessageParams {
  return params(config, PROOF_SYSTEM, proofInstruction(lines, now.toISOString().slice(0, 10)), 0, {
    name: PROOF_TOOL,
    description: "Say whether each line is borne out by its page. Call once, at the end.",
    input_schema: asked(ReadingsInput),
  });
}

/**
 * The rounds whose every line is borne out, as far as its page could be read: one that couldn't be
 * stands as the first two looks left it. A trio only loses the note that isn't, and a Big One the
 * question, while there are three left.
 */
export function borneOut(week: Week, lines: readonly ToldLine[], input: unknown): { week: Week; dropped: string[]; rejected: string[] } {
  const list = (input && typeof input === "object" ? (input as { readings?: unknown }).readings : null) as unknown;
  const dropped: string[] = [];
  const out = new Set<string>();
  const unnoted = new Set<string>();
  const off = new Set<string>();
  for (const r of Array.isArray(list) ? list : []) {
    const read = ReadingInput.safeParse(r);
    const line = read.success && read.data.reading === "no" ? lines[read.data.n - 1] : undefined;
    if (!read.success || !line) continue;
    if (line.note !== undefined) unnoted.add(`${line.id}:${line.note}`);
    else if (line.step !== undefined) off.add(`${line.id}:${line.step}`);
    else out.add(line.id);
    dropped.push(`"${line.text}" (its page doesn't bear it out: ${read.data.because})`);
  }
  const kept = weekWithout(week, out, off);
  const left = idsOf(kept);
  return {
    week: { ...kept, trios: kept.trios.map((t) => ({ ...t, says: t.says.map(({ note, ...s }, i) => (note && !unnoted.has(`${t.id}:${i}`) ? { ...s, note } : s)) })) },
    dropped,
    rejected: namesOf(week, new Set([...idsOf(week)].filter((id) => !left.has(id)))),
  };
}

export interface FoundWeek {
  week: Week;
  /** What the second and third looks kept out, in words, for the server's log. */
  dropped: string[];
  /** What they spoke against, as the next look-up is told not to write it again: a statement, or a title. */
  rejected: string[];
  searches: number;
  /** Why what's told wasn't read against its pages, when that failed: the rounds stand as the first two looks left them. */
  unread: string | null;
}

/** Finds this week's rounds, has them checked by a second Claude that isn't told the answers, and has what they tell read against its pages by a third. `boss`: a Big One is wanted too. */
export async function findWeek(config: Config, streamer: Streamer, have: readonly string[] = [], now = new Date(), { boss = false, signal }: { boss?: boolean; signal?: AbortSignal } = {}): Promise<FoundWeek> {
  const first = await runFind(weekParams(config, now, have, boss), TROOLIES_TOOL, streamer, signal);
  const written = cleanWeek(first.input, first.ledger, now.toISOString().slice(0, 10), have);
  const statements = statementsOf(written);
  if (!statements.length) return { week: written, dropped: [], rejected: [], searches: first.ledger.queries.length, unread: null };
  const second = await runFind(checkParams(config, statements, now), CHECK_TOOL, streamer, signal);
  const agreed = agreedWeek(written, statements, second.input);
  const found = { ...agreed, week: asPlayed(agreed.week), searches: first.ledger.queries.length + second.ledger.queries.length, unread: null };
  const lines = toldLines(agreed.week);
  if (!lines.length) return found;
  try {
    const third = await runFind(proofParams(config, lines, now), PROOF_TOOL, streamer, signal);
    const { week, dropped, rejected } = borneOut(agreed.week, lines, third.input);
    return { ...found, week: asPlayed(week), dropped: [...agreed.dropped, ...dropped], rejected: [...agreed.rejected, ...rejected] };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { ...found, unread: (err as Error).message };
  }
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
    bosses: [
      {
        id: weekId("sample mail aliens", day),
        title: "Mail for the aliens",
        intro: "In 1977, NASA launched two spacecraft called Voyager, each with a message on board for whoever finds it.",
        steps: [
          { ask: "What did they put the message on?", options: ["A gold-plated film reel", "A gold-plated globe", "A gold-plated record"], right: 2, because: "It's a real phonograph record. There's a needle packed with it, and drawings of how to play it." },
          { ask: "Which song did NASA send along?", options: ["\"Johnny B. Goode\"", "\"Here Comes the Sun\"", "\"Rocket Man\""], right: 0, because: "Chuck Berry is out there with Bach, Beethoven and Mozart." },
          { ask: "So where is Voyager 1 now?", options: ["Parked beside Pluto", "Out between the stars", "Circling Neptune"], right: 1, because: "It left the Sun's bubble behind in 2012. Nothing people made had ever done that before." },
        ],
        emoji: "🛰️",
        props: ["📀", "👽", "✉️"],
        topic: "space",
        punch: "Return address: Earth.",
        story: "The record says hello in 55 languages and plays 90 minutes of music. (Sample story: demo mode.)",
        source: { name: "NASA", url: "https://science.nasa.gov/mission/voyager/" },
      },
    ],
  };
}
