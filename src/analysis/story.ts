/**
 * A story on HQ's Trending feed, opened (the owner asked for this in December 2026): tapping a
 * story expands its screen, which gives 2-4 bullets on what the post or article says, and then,
 * only when the story has polarized viewpoints (sources taking opposing sides on it), its
 * **Contested headlines**: the headlines those opposing sources used, each with a link to its page
 * (the owner asked for this in December 2026, in place of always comparing headlines).
 * Claude (the quick model, as for the feed) searches the web a few times for the story and lists
 * both with a tool. As everywhere, a headline is kept only when the searches surfaced that very
 * page, so no headline or link is made up, and each source is listed once.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import type { Config } from "../config.js";
import { supportsFallbacks } from "../knowledge/triage.js";
import { supportsFast, type Streamer } from "./analyzer.js";
import type { FeedStory } from "./feed.js";
import { one, runFind, siteOf, sourceKeys } from "./finds.js";
import type { UrlLedger } from "./grounding.js";
import { lessViral, titleWithoutViral } from "./wording.js";

type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

export const STORY_LIMITS = {
  /** Bullets on what the story says: at least 2 are asked for, at most 4 kept. */
  minBullets: 2,
  bullets: 4,
  /** Headlines from other sources: 3-5 are asked for. */
  minHeadlines: 3,
  headlines: 5,
  /** Web searches one look-up may make (about a cent each). */
  searches: 3,
  maxTokens: 4000,
};

export const STORY_TOOL = "list_story_brief";

/** The headline another source used for the same story. */
export interface StoryHeadline {
  /** The headline, as that source wrote it. */
  title: string;
  /** Who published it: "Fox News", "BBC". */
  source: string;
  url: string;
  site: string;
  /** How its headline frames the story differently, in a few words ("Stresses the cost to taxpayers"). */
  angle: string;
}

/** What an opened story's screen shows. */
export interface StoryBrief {
  url: string;
  bullets: string[];
  /** Whether sources take opposing sides on this story. Only then are there headlines. (Briefs from before this have none.) */
  contested?: boolean;
  headlines: StoryHeadline[];
  found_at: string;
  model: string;
}

const HeadlineInput = z.object({
  title: z.string().describe("The headline exactly as that source wrote it (as it appeared in your search results), not reworded."),
  source: z.string().describe('Who published it, short: "Fox News", "The Guardian", "Snopes", "Reuters".'),
  url: z.string().describe("Its page, exactly as it appeared in your search results."),
  angle: z.string().describe('How this headline frames the story differently from the others, in about 6 words: "Stresses the cost to taxpayers", "Calls the claim false outright", "Leads with the local angle". "" if it frames it the same way.'),
});

const BriefInput = z.object({
  bullets: z.array(z.string()).describe("2 to 4 bullets on what the post or article says: its main points, each one plain sentence of about 14 words (under 110 characters), the most important first."),
  contested: z.boolean().describe("true only when this story has polarized viewpoints: sources take opposing sides on it (what happened, who is to blame, whether it is true, or what it means), and their headlines show it. false for a story reported much the same way everywhere, such as a recall, a weather event, or an uncontested fact-check."),
  headlines: z.array(HeadlineInput).describe("Only when contested is true: 3 to 5 headlines other sources used for this same story, from sources on opposing sides, each from a different source. Empty when contested is false."),
});

export const STORY_SYSTEM = `You are troonooz's news researcher. troonooz checks whether things people see online can be trusted. A reader has opened one story on their Trending feed. Search the web for that story, then, with the tool you're given, say briefly what it says and, only if the story has polarized viewpoints, show the contested headlines: how sources on opposing sides headlined the same story.

Rules:
- The bullets say what the post or article itself says, from what your searches show of it. Plain and neutral, no opinions of your own. If you can't tell what it says beyond its headline, give fewer bullets rather than guess.
- Decide first whether the story is contested: do sources take opposing sides on it? Most stories aren't: a recall, a scam warning, a storm, a plain fact-check are reported much the same way everywhere. For those, set contested to false and list no headlines. Don't stretch small differences of emphasis into a dispute.
- When it is contested, the headlines are for the same story (the same event, claim or announcement), from other sources than the one the reader opened, chosen so the opposing sides both show: outlets with different leanings, a fact-checker, a wire service. One headline for each source.
- Give each headline exactly as that source wrote it, and its exact URL from your search results. Never make up a headline or a link: list fewer rather than guess, and none if no other source covered it.
- Write in American English. Never use the word "viral" in your own words: say "widely shared" or give the number.
- When you're done searching, call the tool once with everything. Don't write anything else.`;

/** What to look up: this story. */
export function storyInstruction(story: Pick<FeedStory, "title" | "source" | "url" | "what" | "posted">, today: string): string {
  const opened = { headline: story.title, source: story.source, page: story.url, about: story.what || undefined, published: story.posted ?? undefined };
  return (
    `Today is ${today}. The reader opened this story:\n\n<story>\n${JSON.stringify(opened, null, 1)}\n</story>\n\n` +
    `Make up to ${STORY_LIMITS.searches} searches for it and for how others reported it. Then call ${STORY_TOOL} with ${STORY_LIMITS.minBullets} to ${STORY_LIMITS.bullets} bullets on what it says, whether the story is contested (sources take opposing sides on it), and, only if it is, ${STORY_LIMITS.minHeadlines} to ${STORY_LIMITS.headlines} headlines that sources on opposing sides used for the same story.`
  );
}

/** The request for one story's look-up. */
export function storyParams(story: FeedStory, config: Config, now = new Date()): MessageParams {
  const model = config.findModel;
  return {
    model,
    max_tokens: STORY_LIMITS.maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort: config.findEffort },
    system: STORY_SYSTEM,
    messages: [{ role: "user", content: storyInstruction(story, now.toISOString().slice(0, 10)) }],
    tools: [
      { type: "web_search_20260209", name: "web_search", max_uses: STORY_LIMITS.searches, allowed_callers: ["direct"] },
      {
        name: STORY_TOOL,
        description: "Say what the story says and list the headlines other sources used for it. Call once, at the end.",
        input_schema: betaZodOutputFormat(BriefInput).schema as Anthropic.Beta.BetaTool.InputSchema,
      },
    ],
    ...(config.fallbacks && supportsFallbacks(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    ...(config.fastMode && supportsFast(model) ? { speed: "fast" as const } : {}),
  } as MessageParams;
}

/**
 * What Claude listed, checked: at most 4 bullets; and only headlines whose pages the searches
 * surfaced, from other sources than the story's own, one for each source, at most 5, and none
 * unless Claude found the story contested and at least two are left.
 */
export function cleanStory(input: unknown, story: Pick<FeedStory, "url" | "source" | "site">, ledger: Pick<UrlLedger, "has">): Pick<StoryBrief, "bullets" | "headlines" | "contested"> {
  const parsed = BriefInput.safeParse(input);
  if (!parsed.success) return { bullets: [], contested: false, headlines: [] };
  const bullets: string[] = [];
  for (const b of parsed.data.bullets) {
    const text = one(lessViral(b).replace(/^[\s•\-–—*]+/, ""), 150);
    if (text && !bullets.includes(text)) bullets.push(text);
    if (bullets.length >= STORY_LIMITS.bullets) break;
  }
  const headlines: StoryHeadline[] = [];
  const taken = new Set(sourceKeys(story));
  // Headlines only for a story with polarized viewpoints (the owner asked for this in December 2026).
  for (const h of parsed.data.contested ? parsed.data.headlines : []) {
    const url = (h.url ?? "").trim();
    if (!/^https?:\/\//i.test(url) || url === story.url || !ledger.has(url)) continue;
    // A source's own headline, kept as written (only "viral" is reworded, as everywhere).
    const title = one(titleWithoutViral(h.title), 140);
    if (!title) continue;
    const from = { source: one(h.source, 50), site: siteOf(url) };
    const keys = sourceKeys(from);
    if (keys.some((k) => taken.has(k))) continue;
    for (const k of keys) taken.add(k);
    headlines.push({ title, source: from.source || from.site, url, site: from.site, angle: one(lessViral(h.angle ?? ""), 70) });
    if (headlines.length >= STORY_LIMITS.headlines) break;
  }
  // Opposing sides take at least two headlines to show.
  const contested = headlines.length >= 2;
  return { bullets, contested, headlines: contested ? headlines : [] };
}

/** Looks one story up: what it says, and how other sources headlined it. */
export async function findStory(story: FeedStory, config: Config, streamer: Streamer, signal?: AbortSignal): Promise<StoryBrief> {
  const params = storyParams(story, config);
  const { input, ledger } = await runFind(params, STORY_TOOL, streamer, signal);
  const found = cleanStory(input, story, ledger);
  if (!found.bullets.length && !found.headlines.length) throw new Error("troonooz couldn't read this story just now.");
  return { url: story.url, ...found, found_at: new Date().toISOString(), model: params.model };
}

/** A sample for demo mode. */
export function demoStory(story: FeedStory): StoryBrief {
  const other = (n: number, title: string, source: string, angle: string): StoryHeadline => ({ title, source, url: `https://example.com/headlines/${n}`, site: "example.com", angle });
  return {
    url: story.url,
    bullets: [
      `Sample point: what "${one(story.title, 60)}" reports, in a sentence (demo mode).`,
      "Sample point: who is involved, and when it happened.",
      "Sample point: what is confirmed and what is still unclear.",
    ],
    contested: true,
    headlines: [
      other(1, "Officials confirm the report, urge calm", "Example Wire", "Sticks to the official account"),
      other(2, "What they aren't telling you about this story", "Example Opinion", "Suggests something is hidden"),
      other(3, "Fact check: what's true and what isn't", "Example Fact Check", "Weighs each claim"),
    ],
    found_at: new Date().toISOString(),
    model: "demo",
  };
}
