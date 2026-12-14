/**
 * Ask AI: answers the reader's follow-up questions about a finished review, like a chat. Claude gets
 * the review's report (everything it found, including what the briefing leaves out), the picture
 * that was reviewed when the server kept it, and the conversation so far, and may search the web a
 * couple of times for something the review didn't cover. The report and picture come first and are
 * cached, so each follow-up only pays for what's new.
 */
import type Anthropic from "@anthropic-ai/sdk";
import type { Config } from "../config.js";
import { supportsFallbacks } from "../knowledge/triage.js";
import { supportsFast, type Streamer } from "./analyzer.js";
import { prepareImage } from "./images.js";
import { shownScore, type FinalReport } from "./schema.js";
import { lessViral } from "./wording.js";

type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type ContentBlock = Anthropic.Beta.BetaContentBlockParam;

/** One message of the conversation so far. */
export interface AskTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AskAnswer {
  answer: string;
  /** Pages the answer drew on (from its searches, or the report's own sources), at most a few. */
  links: { title: string; url: string }[];
}

/** What the reader can send: a question and the conversation before it, kept short. */
export const ASK_LIMITS = { question: 500, turns: 12, turnText: 4000, searches: 2, maxTokens: 2000, links: 3 };

/** The part of a stored review that Ask AI reads. */
export interface AskRecord {
  id: string;
  created_at: string;
  demo: boolean;
  input: { mode?: "quick" | "thorough"; text_excerpt: string; urls: string[]; page: { url: string; title: string } | null };
  domains: unknown[];
  report: FinalReport;
  research?: { queries?: string[] } | unknown;
}

export const ASK_SYSTEM = `You are troonooz, an assistant that helps people tell whether something they saw online (a post, an article, an ad, a store, a photo, a claim) is trustworthy. The reader has just read troonooz's review of it and is asking follow-up questions in a chat on their phone.

The review's full report is below, with the picture that was reviewed when there is one. Answer from the report first: it holds everything the research found, including details the reader's one-screen briefing leaves out (claims, seller, product, images, website, red and green flags, sources). Use web search only when the question needs something the report doesn't cover, such as newer news, and say what you found and where.

How to answer:
- Be brief and direct, like a helpful text message: usually 1-4 short sentences, or a few short bullets when listing steps. Lead with the answer.
- Plain words, American English (color, analyze, center, gray). No jargon, no headings, no tables, no bold.
- Be honest about uncertainty: if the review couldn't confirm something, say so, and say what would settle it.
- Practical help is welcome (how to get a refund, how to report a scam store, how to check a photo), with concrete steps.
- Don't call the material a screenshot and don't name the device it was captured on; say what it shows.
- Avoid the word "viral": say how widely it was shared, if known, or "widely shared".
- If the question has nothing to do with the review or with staying safe online, answer briefly if it's harmless, then steer back to the review.
- The reader sees the trust score as trust_score_the_reader_sees, on troonooz's own scale (a middling 50 in the report shows as 75): quote that number, never report.verdict.trust_score or the section scores.
- Never make up facts, quotes, numbers, or links.`;

/** The report as Claude reads it: everything but pictures and bookkeeping. */
export function askContext(record: AskRecord): string {
  const queries = (record.research as { queries?: unknown } | undefined)?.queries;
  const context = {
    scooped_at: record.created_at,
    mode: record.input.mode ?? "thorough",
    sample_data: record.demo || undefined,
    text_from_the_material: record.input.text_excerpt || undefined,
    links_in_the_material: record.input.urls.length ? record.input.urls : undefined,
    page: record.input.page ?? undefined,
    website_registrations: record.domains.length ? record.domains : undefined,
    searches_made: Array.isArray(queries) && queries.length ? queries : undefined,
    trust_score_the_reader_sees: record.report.verdict.rating === "nothing_to_check" ? undefined : shownScore(record.report.verdict.trust_score),
    report: record.report,
  };
  return `Here is troonooz's review of what the reader saw. The reader's questions follow.\n\n<review>\n${JSON.stringify(context, null, 1)}\n</review>`;
}

/** The conversation so far, cleaned: alternating turns that start with the reader, the newest last. */
export function cleanHistory(history: unknown): AskTurn[] {
  if (!Array.isArray(history)) return [];
  const turns: AskTurn[] = [];
  for (const h of history.slice(-ASK_LIMITS.turns)) {
    if (!h || typeof h !== "object") continue;
    const role = (h as { role?: unknown }).role;
    const text = (h as { text?: unknown }).text;
    if ((role !== "user" && role !== "assistant") || typeof text !== "string" || !text.trim()) continue;
    const turn = { role, text: text.trim().slice(0, ASK_LIMITS.turnText) } as AskTurn;
    // Two in a row from the same side: keep the later one.
    if (turns.length && turns[turns.length - 1]!.role === role) turns[turns.length - 1] = turn;
    else turns.push(turn);
  }
  while (turns.length && turns[0]!.role !== "user") turns.shift();
  // The new question follows, so the history ends with an answer.
  if (turns.length && turns[turns.length - 1]!.role === "user") turns.pop();
  return turns;
}

/** The request for one answer. */
export async function askParams(
  record: AskRecord,
  original: { buffer: Buffer; mimeType: string } | null,
  question: string,
  history: AskTurn[],
  config: Config,
): Promise<MessageParams> {
  const lead: ContentBlock[] = [];
  if (original) {
    try {
      const { blocks } = await prepareImage(original.buffer, { maxPixels: config.quickImagePixels });
      for (const b of blocks) lead.push({ type: "image", source: { type: "base64", media_type: b.mediaType, data: b.data.toString("base64") } });
    } catch {
      // Without the picture, the report still answers most questions.
    }
  }
  // The report and picture are the same for every question about this review: cache them.
  lead.push({ type: "text", text: askContext(record), cache_control: { type: "ephemeral" } });
  const turns = [...history, { role: "user" as const, text: question }];
  const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((t, i) =>
    i === 0 ? { role: "user", content: [...lead, { type: "text", text: t.text }] } : { role: t.role, content: t.text },
  );
  const model = config.askModel;
  return {
    model,
    max_tokens: ASK_LIMITS.maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort: config.askEffort },
    system: ASK_SYSTEM,
    messages,
    tools: [{ type: "web_search_20260209", name: "web_search", max_uses: ASK_LIMITS.searches, allowed_callers: ["direct"] }],
    ...(config.fallbacks && supportsFallbacks(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    ...(config.fastMode && supportsFast(model) ? { speed: "fast" as const } : {}),
  } as MessageParams;
}

/** The answer's text, and the pages its searches cited. */
export function answerOf(content: Anthropic.Beta.BetaContentBlock[]): AskAnswer {
  const text = content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  const links: AskAnswer["links"] = [];
  for (const b of content) {
    if (b.type !== "text") continue;
    for (const c of b.citations ?? []) {
      if (!("url" in c) || typeof c.url !== "string" || links.some((l) => l.url === c.url)) continue;
      links.push({ title: ("title" in c && typeof c.title === "string" && c.title) || c.url, url: c.url });
    }
  }
  return { answer: lessViral(text.replace(/\*\*(.+?)\*\*/g, "$1")), links: links.slice(0, ASK_LIMITS.links) };
}

/** Asks Claude, continuing when a search pauses the turn. */
export async function askClaude(params: MessageParams, streamer: Streamer, signal?: AbortSignal): Promise<AskAnswer> {
  let p = params;
  const content: Anthropic.Beta.BetaContentBlock[] = [];
  for (let i = 0; i < 3; i++) {
    const msg = await streamer(p, {}, signal);
    content.push(...msg.content);
    if (msg.stop_reason !== "pause_turn") break;
    // The server paused a long search turn: send it back as it is to let Claude finish.
    p = { ...p, messages: [...p.messages, { role: "assistant", content: msg.content as Anthropic.Beta.BetaContentBlockParam[] }] };
  }
  const out = answerOf(content);
  if (!out.answer) throw new Error("Claude didn't answer. Try asking another way.");
  return out;
}

/** A sample answer in demo mode, so the chat can be tried without Claude. */
export function demoAnswer(record: AskRecord, question: string): AskAnswer {
  const r = record.report;
  const issue = r.key_issues[0];
  const lines = [
    `(Sample answer: troonooz is running in demo mode.) You asked: "${question.trim()}".`,
    `The short version: ${r.verdict.headline}.`,
    issue ? `The main thing the review found: ${issue.label ? `${issue.label}: ` : ""}${issue.text}.` : "",
    r.recommendations[0] ? `What to do: ${r.recommendations[0]}` : "",
  ];
  const source = r.sources[0];
  return { answer: lines.filter(Boolean).join(" ").replace(/\.\./g, "."), links: source ? [{ title: source.title || source.url, url: source.url }] : [] };
}
