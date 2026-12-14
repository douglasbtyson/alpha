/**
 * HQ's Trending feed (the owner asked for it in December 2026, in place of the list of reviews
 * there, which now live under Posts and Products): recent stories from around the web, chosen by
 * what the reader has shown an interest in, which is what they've reviewed. Claude (the quick
 * model, as for Trending Posts) is given the titles of the reader's recent reviews, searches the
 * web a few times, and lists stories from the last few days on those subjects with a tool. As
 * everywhere, a story is kept only when the searches surfaced that very page, so nothing made up is
 * shown, and at most two come from any one source. Each story's picture is the one its own page
 * names (thumbs.ts). A reader with no reviews yet gets stories people are checking right now.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import type { Config } from "../config.js";
import { supportsFallbacks } from "../knowledge/triage.js";
import { supportsFast, type Streamer } from "./analyzer.js";
import { one, runFind, siteOf, sourceKeys } from "./finds.js";
import type { UrlLedger } from "./grounding.js";
import { lessViral, titleWithoutViral } from "./wording.js";

type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

export const FEED_LIMITS = {
  /** Stories the feed starts with (the owner asked for 10 in December 2026), and the fewest worth showing. */
  stories: 10,
  min: 4,
  /** How many Claude is asked for, so that 10 are left once the ones whose pages the searches didn't surface are dropped. */
  ask: 14,
  /** Scrolling past the bottom of the feed adds this many more (the owner asked for this in December 2026), up to `most` in all. */
  more: 5,
  most: 40,
  /** Web searches one look-up may make (about a cent each), and one that only adds stories. */
  searches: 5,
  moreSearches: 3,
  /** The most from any one source (an outlet, a site, or an account). */
  perSource: 2,
  /** How many of the reader's newest reviews say what they're interested in. */
  interests: 30,
  maxTokens: 8000,
};

export const FEED_TOOL = "list_trending_stories";

/** One thing the reader reviewed: what says what they're interested in. */
export interface Interest {
  title: string;
  kind: "products" | "posts" | "nothing";
  /** Where it was seen ("Facebook"), when known. */
  seen_on: string;
  scooped_at: string;
}

export interface FeedStory {
  /** Its headline, short. */
  title: string;
  /** Who published or posted it: "AP News", "r/weather on Reddit". */
  source: string;
  /** What it's about, in about 12 words. */
  what: string;
  /** The interest it was chosen for, in 1-3 words ("Storm hoaxes", "Online shopping scams"). */
  topic: string;
  url: string;
  site: string;
  kind: "news" | "social" | "video" | "forum" | "blog" | "other";
  /** When it was published, as found ("2 days ago", "Dec 5"), when known. */
  posted: string | null;
  /** The picture its page names for itself, when it has one. */
  image: string | null;
  /** One emoji that pictures what it's about, which the app draws in place of a missing picture (stories from before this have none). */
  icon?: string | null;
}

export interface Feed {
  stories: FeedStory[];
  found_at: string;
  /** How many reviews the reader had when it was found (a feed found for no reviews is found again once there are some). */
  scoops: number;
  searches: string[];
  model: string;
}

const StoryInput = z.object({
  title: z.string().describe("Its headline, shortened if needed (under 70 characters)."),
  source: z.string().describe('Who published or posted it, short: "AP News", "Consumer Reports", "r/scams on Reddit", "@NWS on X".'),
  what: z.string().describe("What it's about and why it matters, in about 12 words (under 90 characters)."),
  icon: z.string().optional().describe('One emoji that pictures what this story is about, for when its page has no picture: "🌀" for a hurricane hoax, "🛍️" for a fake store, "💊" for a supplement claim, "🤖" for an AI-made photo. Just the emoji.'),
  topic: z.string().describe('Its subject, in 1-3 words in Title Case: "Storm Hoaxes", "Shopping Scams", "AI Photos". Every story has a different one: no two stories share a subject.'),
  url: z.string().describe("Its page, exactly as it appeared in your search results."),
  kind: z.enum(["news", "social", "video", "forum", "blog", "other"]),
  posted: z.string().describe('When it was published, as found ("2 days ago", "Dec 5"). "" if unknown.'),
});

const FeedInput = z.object({
  stories: z.array(StoryInput).describe("The stories, the newest and most relevant to the reader first, each about a different story."),
});

export const FEED_SYSTEM = `You are troonooz's news researcher. troonooz checks whether things people see online (ads, stores, posts, articles, claims) can be trusted. Each reader has a Trending feed: recent stories chosen for what that reader has shown an interest in. Search the web, then list what you found with the tool you're given.

Rules:
- List only pages that appeared in your search results, with the exact URL from the results. Never make up a story or a link: list fewer rather than guess.
- Recent means the last few days, a week or two at most. Say when each was published when the results show it.
- Prefer reporting from established outlets, fact-checkers, consumer watchdogs, and official sources, with some widely discussed posts or threads when they add something.
- Write in American English. Never use the word "viral": say "widely shared" or give the number.
- When you're done searching, call the tool once with everything. Don't write anything else.`;

/** What to find: stories for these interests, or, with none, stories people are checking now. */
export function feedInstruction(interests: Interest[], today: string, have: Pick<FeedStory, "title" | "topic" | "source">[] = [], count = FEED_LIMITS.ask): string {
  const searches = have.length ? FEED_LIMITS.moreSearches : FEED_LIMITS.searches;
  // Adding to a feed: what's on it already, so every new story is a different one on a different subject.
  const already = have.length
    ? ` These stories are on this reader's feed already:\n\n<on_the_feed>\n${JSON.stringify(have.map((s) => ({ title: s.title, subject: s.topic, source: s.source })), null, 1)}\n</on_the_feed>\n\nFind ${count} more: none of those stories again, and none on a subject listed there.`
    : "";
  const want = `${have.length ? already + " Each" : `Find ${count} recent stories (at least ${FEED_LIMITS.stories}), each`} about a different subject, at most ${FEED_LIMITS.perSource} from any one source (outlet, site, or account). Make up to ${searches} searches, then call ${FEED_TOOL}.`;
  if (!interests.length) {
    return (
      `Today is ${today}. This reader hasn't reviewed anything yet. Find the stories people are checking right now: widely shared claims and photos that fact-checkers have just looked into, scams and fake stores going around, and recalls or warnings about products sold online. A mix of those. ` +
      want
    );
  }
  const listed = interests.map((i) => ({ scooped: i.title, kind: i.kind === "products" ? "something sold or advertised" : "a post, article or claim", seen_on: i.seen_on || undefined, when: i.scooped_at.slice(0, 10) }));
  return (
    `Today is ${today}. Here is what this reader has reviewed lately, newest first:\n\n<reviews>\n${JSON.stringify(listed, null, 1)}\n</reviews>\n\n` +
    "Work out the handful of subjects this reader keeps coming back to (the kinds of stories, places, people, products, brands, and scams), weighing what they reviewed most recently and most often. " +
    "Then find recent stories on those subjects that this reader would want to see: new developments, similar stories elsewhere, new scams or recalls of the same kind, and what's being widely shared about them now. " +
    "Not the very stories they already reviewed, unless there is real news about one. Every story must be about a different subject: never two on the same subject (two warnings about fake stores, two old storm photos), even from different sources. Spread them across this reader's interests, one story for each subject. " +
    "Choose what is trending now, articles and widely shared posts alike, and list them with the most relevant to this reader first. " +
    want
  );
}

/** The request for one look-up of the feed. */
export function feedParams(interests: Interest[], config: Config, now = new Date(), have: FeedStory[] = [], count = FEED_LIMITS.ask): MessageParams {
  const model = config.findModel;
  return {
    model,
    max_tokens: FEED_LIMITS.maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort: config.findEffort },
    system: FEED_SYSTEM,
    messages: [{ role: "user", content: feedInstruction(interests, now.toISOString().slice(0, 10), have, count) }],
    tools: [
      { type: "web_search_20260209", name: "web_search", max_uses: have.length ? FEED_LIMITS.moreSearches : FEED_LIMITS.searches, allowed_callers: ["direct"] },
      {
        name: FEED_TOOL,
        description: "List the trending stories you found. Call once, at the end.",
        input_schema: betaZodOutputFormat(FeedInput).schema as Anthropic.Beta.BetaTool.InputSchema,
      },
    ],
    ...(config.fallbacks && supportsFallbacks(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    ...(config.fastMode && supportsFast(model) ? { speed: "fast" as const } : {}),
  } as MessageParams;
}

/** The stories Claude listed, checked: only pages the searches surfaced, no repeats, at most two from any one source. */
/** A subject as it's compared: its words in lower case without their plural "s", in order, so "Storm Hoaxes" and "storm hoax" are one subject. */
export function subjectKey(topic: string): string {
  return topic
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 ? w.replace(/(es|s)$/, "") : w))
    .join(" ");
}

/** The emoji Claude chose for a story, if that's what it is: short, and no letters or digits. */
export function iconOf(raw: string | undefined): string | null {
  const icon = (raw ?? "").trim();
  return icon && [...icon].length <= 6 && !/[\p{L}\p{N}\s]/u.test(icon) ? icon : null;
}

/** `have`: the stories on the feed already, which the new ones are checked against too; at most `limit` are kept. */
export function cleanFeed(input: unknown, ledger: Pick<UrlLedger, "has">, have: FeedStory[] = [], limit = FEED_LIMITS.stories): FeedStory[] {
  const parsed = FeedInput.safeParse(input);
  if (!parsed.success) return [];
  const out: FeedStory[] = [];
  const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const perSource = new Map<string, number>();
  // Each story is about a different subject (the owner asked for this in December 2026): a second one on a subject is left out.
  const subjects = new Set<string>();
  for (const h of have) {
    for (const k of sourceKeys({ source: h.source, site: h.site })) perSource.set(k, (perSource.get(k) ?? 0) + 1);
    if (subjectKey(h.topic)) subjects.add(subjectKey(h.topic));
  }
  const taken = (url: string, title: string) => [...have, ...out].some((o) => o.url === url || titleKey(o.title) === titleKey(title));
  for (const s of parsed.data.stories) {
    if (out.length >= limit) break;
    const url = (s.url ?? "").trim();
    if (!/^https?:\/\//i.test(url) || !ledger.has(url)) continue;
    const title = one(titleWithoutViral(lessViral(s.title)), 110);
    if (!title || taken(url, title)) continue;
    const topic = one(lessViral(s.topic), 28);
    const subject = subjectKey(topic);
    if (subject && subjects.has(subject)) continue;
    const from = { source: one(s.source, 50), site: siteOf(url) };
    const keys = sourceKeys(from);
    if (keys.some((k) => (perSource.get(k) ?? 0) >= FEED_LIMITS.perSource)) continue;
    for (const k of keys) perSource.set(k, (perSource.get(k) ?? 0) + 1);
    if (subject) subjects.add(subject);
    out.push({ title, source: from.source, what: one(lessViral(s.what), 110), topic, url, site: from.site, kind: s.kind, posted: one(s.posted, 30) || null, image: null, icon: iconOf(s.icon) });
  }
  return out;
}

/** Finds the feed's stories for these interests (without their pictures: see server/feed.ts). */
export async function findFeed(interests: Interest[], config: Config, streamer: Streamer, signal?: AbortSignal): Promise<Feed> {
  const params = feedParams(interests, config);
  const { input, ledger } = await runFind(params, FEED_TOOL, streamer, signal);
  return { stories: cleanFeed(input, ledger), found_at: new Date().toISOString(), scoops: interests.length, searches: ledger.queries, model: params.model };
}

/** Finds up to `count` more stories for a feed that has `have`: different stories, on different subjects. */
export async function findMoreFeed(interests: Interest[], have: FeedStory[], count: number, config: Config, streamer: Streamer, signal?: AbortSignal): Promise<{ stories: FeedStory[]; searches: string[] }> {
  // A few more are asked for than wanted: some pages won't have come up in the searches.
  const params = feedParams(interests, config, new Date(), have, count + 3);
  const { input, ledger } = await runFind(params, FEED_TOOL, streamer, signal);
  return { stories: cleanFeed(input, ledger, have, count), searches: ledger.queries };
}

/** Sample stories for demo mode. */
export function demoFeed(interests: Interest[]): Feed {
  const about = interests[0]?.title || "what you review";
  const icons = ["📰", "🌀", "🛍️", "🤖", "🔥", "📦", "🎁", "💊", "🗞️", "⭐"];
  const story = (n: number, title: string, source: string, what: string, topic: string, kind: FeedStory["kind"], posted: string): FeedStory => ({
    icon: icons[n - 1] ?? "📰",
    title,
    source,
    what,
    topic,
    url: `https://example.com/trending/${n}`,
    site: "example.com",
    kind,
    posted,
    image: null,
  });
  return {
    stories: [
      story(1, `More stories like ${about}`, "Example News", "Sample story: a roundup chosen from your reviews (demo mode).", "Your Reviews", "news", "Today"),
      story(2, "Old storm photos are being shared as new again", "Example Fact Check", "Sample story: recycled disaster pictures, traced (demo mode).", "Storm Hoaxes", "news", "Yesterday"),
      story(3, "Watchdog warns of look-alike designer outlet sites", "Example Consumer Watch", "Sample story: how the fake stores work (demo mode).", "Shopping Scams", "news", "2 days ago"),
      story(4, "How to tell an AI-made photo from a real one", "r/example on Reddit", "Sample thread: tips people are passing around (demo mode).", "AI Photos", "forum", "3 days ago"),
      story(5, "Recall: popular space heater sold online", "Example Safety Board", "Sample story: what to do if you bought one (demo mode).", "Recalls", "news", "4 days ago"),
      story(6, "Fake delivery texts are going around again", "Example Postal Watch", "Sample story: what the texts look like (demo mode).", "Delivery Scams", "news", "4 days ago"),
      story(7, "That celebrity giveaway isn't real", "Example Fact Check", "Sample story: a fake endorsement, traced (demo mode).", "Fake Endorsements", "news", "5 days ago"),
      story(8, "Miracle supplement ads face new warnings", "Example Health Desk", "Sample story: what regulators said (demo mode).", "Supplement Claims", "news", "5 days ago"),
      story(9, "A years-old crime story is being shared as new", "Example Local News", "Sample story: when it really happened (demo mode).", "Old News", "news", "6 days ago"),
      story(10, "How review sites spot fake five-star reviews", "Example Tech", "Sample story: the telltale patterns (demo mode).", "Fake Reviews", "blog", "A week ago"),
    ],
    found_at: new Date().toISOString(),
    scoops: interests.length,
    searches: [],
    model: "demo",
  };
}

/** Sample stories that scrolling past the bottom adds, for demo mode. */
export function demoMoreFeed(have: FeedStory[], count: number): FeedStory[] {
  return Array.from({ length: count }, (_, i) => {
    const n = have.length + i + 1;
    return {
      title: `Another sample story (${n})`,
      source: "Example News",
      what: "Sample story: added by scrolling past the bottom (demo mode).",
      topic: `Sample ${n}`,
      url: `https://example.com/trending/${n}`,
      site: "example.com",
      kind: "news" as const,
      posted: "Today",
      image: null,
      icon: "📰",
    };
  });
}
