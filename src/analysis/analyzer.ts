import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import type { Config } from "../config.js";
import { buildUserContent, type EvidenceImage, type PreparedEvidence } from "./evidence.js";
import { applyGrounding, UrlLedger } from "./grounding.js";
import { zoomCrop } from "./images.js";
import { NUDGE_SUBMIT, SYSTEM_PROMPT, type CheckMode } from "./prompts.js";
import { extractDraft, type ReportDraft } from "./draft.js";
import { supportsFallbacks } from "../knowledge/triage.js";
import { normalizeReport, ReportSchema, type FinalReport, type FocusArea } from "./schema.js";
import { repairReport } from "./repair.js";
import { repairJsonText } from "./jsonfix.js";

type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type BetaMessage = Anthropic.Beta.BetaMessage;
type ContentBlock = Anthropic.Beta.BetaContentBlock;
type ContentBlockParam = Anthropic.Beta.BetaContentBlockParam;
type ToolResult = Anthropic.Beta.BetaToolResultBlockParam;
type ToolUse = Anthropic.Beta.BetaToolUseBlock;
type MessageParam = Anthropic.Beta.BetaMessageParam;
type ToolUnion = Anthropic.Beta.BetaToolUnion;

/** Live progress surfaced to the UI while an analysis runs. */
export type ProgressEvent =
  | { type: "status"; message: string }
  | { type: "thinking" }
  | { type: "search"; query: string }
  | { type: "fetch"; url: string }
  | { type: "results"; count: number }
  | { type: "zoom"; image: string; reason: string }
  | { type: "lookup"; query: string }
  | { type: "writing" }
  | { type: "fallback"; from: string; to: string }
  /** The verdict and summary so far, while the report is being written. Not stored in job history. */
  | { type: "draft"; draft: ReportDraft };

export interface StreamHooks {
  /** The API has answered the request (HTTP response headers, after any automatic retries). */
  onConnect?: () => void;
  /** The reply has begun (the API's message_start): Claude is about to think or write. */
  onMessageStart?: () => void;
  onBlockStart?: (block: ContentBlock) => void;
  onBlock?: (block: ContentBlock) => void;
  /** Raw JSON fragment of a client tool's input as it streams. */
  onToolInputDelta?: (toolName: string, partialJson: string) => void;
  /** A tool's input wasn't valid JSON but was fixed here (`problem` says what was wrong), so the turn stands. */
  onInputRepaired?: (toolName: string, problem: string) => void;
}

/**
 * Sends one streaming request and resolves with the complete message. The
 * indirection lets tests substitute a scripted model. `signal` stops the request
 * (a review made unnecessary by a match found while it ran).
 */
export type Streamer = (params: MessageParams, hooks: StreamHooks, signal?: AbortSignal) => Promise<BetaMessage>;

/** A tool's input came back as JSON that couldn't be read even after repair; the turn should be re-run. */
export class ToolInputError extends Error {
  constructor(
    message: string,
    /** What was wrong with the JSON and where, for the server log. */
    readonly detail?: string,
  ) {
    super(message);
  }
}

/** A JSON.parse error in a few words, with the text around where it went wrong ("…near "says "free" iPho""). */
export function describeJsonError(text: string, err: unknown): string {
  const message = (err instanceof Error ? err.message : String(err))
    .split("\n")[0]!
    .replace(/ \(line \d+ column \d+\)/, "")
    .slice(0, 160);
  const at = /position (\d+)/.exec(message);
  if (!at) return message;
  const pos = Number(at[1]);
  return `${message}, near ${JSON.stringify(text.slice(Math.max(0, pos - 50), pos + 30))}`;
}

/**
 * A tool's raw input, read as leniently as is safe: as it is; else its first complete JSON value
 * (a stray character after an otherwise complete report); else with Claude's small JSON slips fixed
 * (`repairJsonText`). `repaired` says what was wrong when it had to be fixed.
 */
export function readToolInput(text: string): { ok: true; value: object; repaired?: string } | { ok: false; problem: string } {
  if (!text.trim()) return { ok: true, value: {} };
  let problem: string;
  try {
    const value: unknown = JSON.parse(text);
    if (value !== null && typeof value === "object") return { ok: true, value };
    problem = "not a JSON object";
  } catch (err) {
    problem = describeJsonError(text, err);
  }
  const leading = leadingJson(text);
  if (leading !== null && typeof leading === "object") return { ok: true, value: leading, repaired: `${problem} (stray text after the report)` };
  const fixed = repairJsonText(text);
  if (fixed !== null) {
    try {
      const value: unknown = JSON.parse(fixed);
      if (value !== null && typeof value === "object" && !Array.isArray(value)) return { ok: true, value, repaired: problem };
    } catch {
      // Not one of the slips fixed there: the turn is asked again.
    }
  }
  return { ok: false, problem };
}

/**
 * The first complete JSON object or array in `text`, ignoring anything after it. Tool input is
 * streamed unvalidated (eager input streaming), and the model occasionally adds a stray character
 * after an otherwise complete report. Undefined when there is no complete, valid value.
 */
export function leadingJson(text: string): unknown {
  const start = text.search(/\S/);
  if (start < 0 || (text[start] !== "{" && text[start] !== "[")) return undefined;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return undefined;
        }
      }
    }
  }
  return undefined;
}

function isToolInputParseError(err: unknown): boolean {
  return err instanceof Anthropic.AnthropicError && !(err instanceof Anthropic.APIError) && /Unable to parse tool parameter JSON/.test(err.message);
}

/** Models that run in fast mode with no beta header or special access. */
export function supportsFast(model: string): boolean {
  return /^claude-(opus-5-5|fable-5-2|mythos-5-2)(\b|$)/.test(model);
}

/** Fast mode is busy (its own rate limit, or out of capacity): run at standard speed instead. */
function fastUnavailable(err: unknown): boolean {
  return err instanceof Anthropic.APIError && (err.status === 429 || err.status === 529);
}

/** How long to stay at standard speed after fast mode was busy: its retry-after, else a minute (at most ten). */
function fastPauseMs(err: unknown): number {
  const header = err instanceof Anthropic.APIError ? err.headers?.get("retry-after") : null;
  const seconds = header ? Number.parseFloat(header) : NaN;
  return Math.min(600, Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000;
}

export function anthropicStreamer(client: Anthropic, log: (line: string) => void = () => {}): Streamer {
  // When fast mode is busy, every review runs at standard speed until this time.
  let fastPausedUntil = 0;
  const standard = (params: MessageParams): MessageParams => {
    const { speed: _speed, ...rest } = params;
    return rest;
  };
  const once = streamOnce(client);
  return async (params, hooks, signal) => {
    if (params.speed !== "fast") return once(params, hooks, { signal });
    if (Date.now() < fastPausedUntil) return once(standard(params), hooks, { signal });
    try {
      // No automatic retries: if fast mode is busy, standard speed now beats fast mode later.
      return await once(params, hooks, { signal, maxRetries: 0 });
    } catch (err) {
      if (!fastUnavailable(err)) throw err;
      fastPausedUntil = Date.now() + fastPauseMs(err);
      log(`[troonooz] fast mode busy (HTTP ${(err as InstanceType<typeof Anthropic.APIError>).status}); using standard speed for ${Math.round((fastPausedUntil - Date.now()) / 1000)}s`);
      return once(standard(params), hooks, { signal });
    }
  };
}

function streamOnce(client: Anthropic) {
  return async (params: MessageParams, hooks: StreamHooks, options: { signal?: AbortSignal; maxRetries?: number }): Promise<BetaMessage> => {
    const stream = client.beta.messages.stream(params, options);
    // Track the tool block being written and pass its raw fragments on. (The SDK's own
    // "inputJson" event parses each snapshot and fails the stream if a fragment can't be parsed.)
    let tool: { index: number; name: string } | null = null;
    // Every tool block's raw input, so a report with a stray trailing character can be repaired.
    const raw = new Map<number, string>();
    stream.on("connect", () => hooks.onConnect?.());
    stream.on("streamEvent", (event) => {
      if (event.type === "message_start") hooks.onMessageStart?.();
      if (event.type === "content_block_start") {
        hooks.onBlockStart?.(event.content_block);
        tool = event.content_block.type === "tool_use" ? { index: event.index, name: event.content_block.name } : null;
        if (tool) raw.set(event.index, "");
      } else if (event.type === "content_block_delta" && event.delta.type === "input_json_delta" && raw.has(event.index)) {
        raw.set(event.index, raw.get(event.index)! + event.delta.partial_json);
        if (tool?.index === event.index) hooks.onToolInputDelta?.(tool.name, event.delta.partial_json);
      }
    });
    stream.on("contentBlock", (block) => hooks.onBlock?.(block));
    try {
      return await stream.finalMessage();
    } catch (err) {
      if (!isToolInputParseError(err)) throw err;
      // The SDK stops at the block whose input it couldn't parse. Rebuild the message from what
      // arrived, reading each tool input as leniently as is safe (see readToolInput).
      const snapshot = stream.currentMessage;
      if (!snapshot) throw new ToolInputError("The model's tool input could not be read.");
      const content = snapshot.content.map((block, i) => {
        if (block.type !== "tool_use" || !raw.has(i)) return block;
        const read = readToolInput(raw.get(i)!);
        if (!read.ok) throw new ToolInputError(`The model's input for ${block.name} was not valid JSON.`, read.problem);
        if (read.repaired) hooks.onInputRepaired?.(block.name, read.repaired);
        return { ...block, input: read.value };
      });
      // The tool block was complete (the error comes at its end), and it is the turn's last block.
      return { ...snapshot, content, stop_reason: snapshot.stop_reason ?? "tool_use" } as BetaMessage;
    }
  };
}

export type AnalysisErrorCode = "refusal" | "incomplete" | "invalid_output" | "cancelled";

export class AnalysisError extends Error {
  constructor(
    readonly code: AnalysisErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface UsageTotals {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
  web_search_requests: number;
  web_fetch_requests: number;
}

export interface AnalysisResult {
  report: FinalReport;
  model: string;
  turns: number;
  zooms: number;
  research: { queries: string[]; fetched: string[]; lookups?: string[]; urlsSeen: number; unseenCitedUrls: string[] };
  /** Milliseconds spent researching (until the report started) and writing the report, and each model turn. */
  timing: { research_ms: number; writing_ms: number; turns: TurnTiming[] };
  usage: UsageTotals;
}

/** One model turn of a review: where its time went, for the server log and the report. */
export interface TurnTiming {
  /** The whole turn, from sending the request to the complete reply. */
  ms: number;
  /**
   * Until the API answered the request (after sending the evidence and any automatic retries).
   * A long wait here is the network, Anthropic's queue, or retries; after it, the time is Claude's.
   */
  answered_ms?: number | null;
  /** Size of the request sent to Claude (KB): the whole conversation so far, images included. */
  sent_kb?: number;
  /** Until the reply began (the API's message_start). A long wait here is time before Claude runs at all. */
  ready_ms?: number | null;
  /** Until the reply's first block started (thinking, text, or a tool call). */
  first_ms: number | null;
  /** Tokens Claude read this turn, cached or not. */
  input_tokens?: number;
  output_tokens: number;
  stop: string;
  /** Tools called this turn, e.g. "web_search", "lookup_prior_findings", "submit_report". */
  tools: string[];
  /** "fast" when the turn ran in fast mode. */
  speed?: string;
  /**
   * What happened to a report submitted this turn: accepted, fixed here (small format or JSON
   * slips), sent back, or garbled (JSON that couldn't be read, so the turn was asked again).
   */
  report?: "accepted" | "fixed" | "rejected" | "garbled";
  /** For a fixed report, the slips fixed here; for a rejected one, the problems sent back to Claude; for a garbled one, what was wrong with its JSON. */
  report_issues?: string;
}

/** Access to findings from earlier checks (the knowledge base), if enabled. */
export interface KnowledgeAccess {
  search(query: string, kind: LookupKind): { text: string; urls: string[]; count: number };
  /** Source URLs cited by the prior findings already in the evidence. */
  priorUrls: string[];
}

export type LookupKind = "any" | "claim" | "vendor" | "source" | "media";

export interface AnalyzeOptions {
  focus: FocusArea[];
  webResearch: boolean;
  source: string;
  today?: string;
  knowledge?: KnowledgeAccess;
  /** "quick": the quick model, low effort, a couple of direct searches, no zooming, short report. Default "thorough". */
  mode?: CheckMode;
  /** Use this model instead of the mode's (e.g. to retry a declined quick check on the thorough model). */
  model?: string;
  /** What the reader says this review should be about, when it corrects an earlier review's focus (Refocus). */
  refocus?: { focus: string; previous: string } | null;
  /** Stops the review (a match found while it ran made it unnecessary). */
  signal?: AbortSignal;
  /** A line for the server log (a report's format slips, for example). */
  note?: (line: string) => void;
  /**
   * Context that arrived after the review started (a story recognized alongside it). Asked before
   * each further turn; text it returns is added once, after that turn's tool results.
   */
  lateContext?: () => string | { text: string; urls: string[] } | null;
}

/** What a check may spend, by mode. */
interface Limits {
  model: string;
  effort: Config["effort"];
  searches: number;
  fetches: number;
  zooms: number;
  /** Whether Claude may search earlier findings with lookup_prior_findings (each search costs a whole turn). */
  lookups: boolean;
  /**
   * Whether Claude may sift search and fetch results with code before reading them (dynamic
   * filtering). It runs in a code sandbox Anthropic starts for the request; quick reviews search
   * directly instead, because with two searches there is little to sift.
   */
  filtering: boolean;
}

function limitsFor(config: Config, mode: CheckMode): Limits {
  if (mode === "quick") {
    return {
      model: config.quickModel,
      effort: config.quickEffort,
      searches: Math.min(config.webSearchMaxUses, config.quickSearches),
      fetches: Math.min(config.webFetchMaxUses, 1),
      zooms: 0,
      // Related findings are already in the evidence; a lookup would add a whole turn to every quick review.
      lookups: false,
      filtering: false,
    };
  }
  return {
    model: config.model,
    effort: config.effort,
    searches: config.webSearchMaxUses,
    fetches: config.webFetchMaxUses,
    zooms: config.maxZooms,
    lookups: true,
    filtering: true,
  };
}

const MAX_TURNS = 16;
const MAX_NUDGES = 2;
const MAX_INVALID_REPORTS = 2;
/** Turns re-run because a tool's input JSON was unreadable. */
const MAX_BAD_JSON = 1;
const MAX_TOKENS = 64_000;

const SUBMIT_TOOL = "submit_report";
const ZOOM_TOOL = "inspect_region";
const LOOKUP_TOOL = "lookup_prior_findings";
const MAX_LOOKUPS = 6;

const LookupInput = z.object({
  query: z.string(),
  kind: z.enum(["any", "claim", "vendor", "source", "media"]),
});

const ZoomInput = z.object({
  image_id: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  reason: z.string(),
});

/**
 * The tools Claude may use. `checkedReport`: the API checks the report's JSON before sending it on
 * (standard streaming) instead of passing it through as Claude writes it (fine-grained streaming,
 * which lets the briefing fill in live but can let a garbled report through). Used when asking again
 * after a garbled report.
 */
function buildTools(limits: Limits, webResearch: boolean, zoomable: boolean, knowledge: boolean, checkedReport = false): ToolUnion[] {
  const tools: ToolUnion[] = [];
  // Without filtering, Claude calls the web tools itself rather than from code in a sandbox.
  const direct = limits.filtering ? {} : { allowed_callers: ["direct" as const] };
  if (webResearch && limits.searches > 0) {
    tools.push({ type: "web_search_20260209", name: "web_search", max_uses: limits.searches, ...direct });
  }
  if (webResearch && limits.fetches > 0) {
    tools.push({ type: "web_fetch_20260209", name: "web_fetch", max_uses: limits.fetches, ...direct });
  }
  if (knowledge) {
    tools.push({
      name: LOOKUP_TOOL,
      description:
        "Search findings from earlier troonooz checks on this server: claims already fact-checked, sellers and websites, " +
        "accounts and news outlets, and images or videos. Each result gives the verdict it received, when it was checked, " +
        "and how many checks agree. Results are dated leads, not verified facts. Use this before web searching for the " +
        "main claims, sellers, and accounts in the material. Query with distinctive keywords (names, handles, domains, " +
        "the key words of a claim), not whole sentences.",
      strict: true,
      eager_input_streaming: true,
      input_schema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Distinctive keywords, a domain, or an account name." },
          kind: { type: "string", enum: ["any", "claim", "vendor", "source", "media"], description: "Restrict to one kind of finding, or any." },
        },
        required: ["query", "kind"],
        additionalProperties: false,
      },
    });
  }
  if (zoomable && limits.zooms > 0) {
    tools.push({
      name: ZOOM_TOOL,
      description:
        "Zoom into a rectangular region of a submitted image or video frame at full original resolution. " +
        "Coordinates are pixels in the image as you were shown it (its stated width x height), origin at the top-left. " +
        "Small regions are magnified with nearest-neighbor scaling, so compression artifacts and edges are shown as they are, not smoothed. " +
        "Use it to examine fine details: hands, faces, text, edges, reflections, UI elements, logos.",
      strict: true,
      eager_input_streaming: true,
      input_schema: {
        type: "object",
        properties: {
          image_id: { type: "string", description: 'Evidence ID of the image, e.g. "img1", "img2.1", "vid1.f3".' },
          x: { type: "integer", description: "Left edge of the region." },
          y: { type: "integer", description: "Top edge of the region." },
          width: { type: "integer", description: "Region width." },
          height: { type: "integer", description: "Region height." },
          reason: { type: "string", description: "What you are checking, in a few words." },
        },
        required: ["image_id", "x", "y", "width", "height", "reason"],
        additionalProperties: false,
      },
    });
  }
  tools.push({
    name: SUBMIT_TOOL,
    description:
      "Submit the final troonooz assessment. Call exactly once, after your investigation, with every field filled. " +
      "This ends the analysis.",
    // Not `strict`: the report schema is too large for the API's constrained-decoding grammar
    // ("The compiled grammar is too large"). The input is validated with Zod below and a failed
    // report is sent back to the model with the validation errors.
    eager_input_streaming: !checkedReport,
    input_schema: betaZodOutputFormat(ReportSchema).schema as Anthropic.Beta.BetaTool.InputSchema,
  });
  return tools;
}

/** What was wrong, field by field. With `input`, a value that isn't one of a field's options is quoted. */
function zodSummary(err: z.ZodError, input?: unknown): string {
  const at = (path: PropertyKey[]): unknown =>
    path.reduce<unknown>((v, key) => (v !== null && typeof v === "object" ? (v as Record<PropertyKey, unknown>)[key] : undefined), input);
  return err.issues
    .slice(0, 12)
    .map((i) => {
      const got = i.code === "invalid_value" ? at(i.path) : undefined;
      const quoted = typeof got === "string" ? ` (got "${got.slice(0, 40)}")` : "";
      return `${i.path.join(".") || "(root)"}: ${i.message}${quoted}`;
    })
    .join("; ");
}

/**
 * Run one verification analysis. A manual agentic loop: Claude reads the
 * evidence, runs server-side web search/fetch, may zoom into images through
 * our inspect_region tool, and finishes by calling submit_report.
 */
export async function analyze(
  evidence: PreparedEvidence,
  options: AnalyzeOptions,
  config: Config,
  streamer: Streamer,
  progress: (e: ProgressEvent) => void = () => {},
): Promise<AnalysisResult> {
  const startedAt = Date.now();
  const mode: CheckMode = options.mode ?? "thorough";
  const limits = limitsFor(config, mode);
  if (options.model) limits.model = options.model;
  const zoomable = evidence.images.length > 0;
  const knowledgeTool = options.knowledge !== undefined && limits.lookups;
  // After a garbled report, the API checks the report's JSON from then on (see buildTools).
  let tools = buildTools(limits, options.webResearch, zoomable, knowledgeTool);
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const imagesById = new Map<string, EvidenceImage>(evidence.images.map((i) => [i.id, i]));

  const messages: MessageParam[] = [
    {
      role: "user",
      content: buildUserContent(evidence, {
        focus: options.focus,
        webResearch: options.webResearch,
        zoomAvailable: zoomable && limits.zooms > 0,
        mode,
        source: options.source,
        today,
        refocus: options.refocus,
      }),
    },
  ];

  const baseParams = {
    model: limits.model,
    max_tokens: MAX_TOKENS,
    thinking: { type: "adaptive" as const },
    output_config: { effort: limits.effort },
    // Tools render before system, so this breakpoint caches tools + system.
    system: [{ type: "text" as const, text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" as const } }],
    // Auto-cache the growing conversation so continuation turns re-read evidence and search results from cache.
    cache_control: { type: "ephemeral" as const },
    tool_choice: { type: "auto" as const },
    ...(config.fallbacks && supportsFallbacks(limits.model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    // Faster writing at a higher price; the streamer drops to standard speed when fast mode is busy.
    ...(config.fastMode && supportsFast(limits.model) ? { speed: "fast" as const } : {}),
  };

  const turnTimings: TurnTiming[] = [];
  let turnStartedAt = 0;
  let answeredAt: number | null = null;
  let readyAt: number | null = null;
  let firstBlockAt: number | null = null;
  const addLateContext = (content: ContentBlockParam[]) => {
    const late = options.lateContext?.();
    if (!late) return;
    // Sources that come with it count as seen, like those of the findings given at the start.
    if (typeof late !== "string") for (const u of late.urls) ledger.add(u);
    content.push({ type: "text", text: typeof late === "string" ? late : late.text });
  };

  const ledger = new UrlLedger();
  const usage: UsageTotals = {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
    web_search_requests: 0,
    web_fetch_requests: 0,
  };
  for (const u of options.knowledge?.priorUrls ?? []) ledger.add(u);
  const lookups: string[] = [];
  let nudges = 0;
  let invalidReports = 0;
  let zooms = 0;
  let announcedThinking = false;
  let writingStartedAt: number | null = null;
  let draftJson = "";
  let draftSentAt = 0;
  let lastDraft = "";
  // This turn's report wasn't valid JSON but was fixed here: what was wrong with it.
  let jsonFixed: string | null = null;
  /** What was wrong with this turn's report JSON, when it was fixed here, forgetting it for the next turn. */
  const takeJsonFixed = (): string | null => {
    const problem = jsonFixed;
    jsonFixed = null;
    return problem;
  };

  const hooks: StreamHooks = {
    onConnect: () => {
      answeredAt ??= Date.now();
    },
    onMessageStart: () => {
      readyAt ??= Date.now();
    },
    onBlockStart: (block) => {
      firstBlockAt ??= Date.now();
      if (block.type === "thinking" && !announcedThinking) {
        announcedThinking = true;
        progress({ type: "thinking" });
      } else if (block.type === "tool_use" && block.name === SUBMIT_TOOL) {
        writingStartedAt = Date.now();
        draftJson = "";
        progress({ type: "writing" });
      }
    },
    onToolInputDelta: (name, part) => {
      if (name !== SUBMIT_TOOL) return;
      draftJson += part;
      const now = Date.now();
      if (now - draftSentAt < 250) return;
      const draft = extractDraft(draftJson);
      const key = draft ? JSON.stringify(draft) : "";
      if (!draft || key === lastDraft) return;
      draftSentAt = now;
      lastDraft = key;
      progress({ type: "draft", draft });
    },
    onBlock: (block) => {
      if (block.type === "server_tool_use") {
        const input = block.input as Record<string, unknown>;
        if (block.name === "web_search" && typeof input.query === "string") progress({ type: "search", query: input.query });
        if (block.name === "web_fetch" && typeof input.url === "string") progress({ type: "fetch", url: input.url });
      } else if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        progress({ type: "results", count: block.content.length });
      } else if (block.type === "fallback") {
        progress({ type: "fallback", from: block.from.model, to: block.to.model });
      }
    },
    onInputRepaired: (name, problem) => {
      if (name === SUBMIT_TOOL) jsonFixed = problem;
    },
  };

  const runZoom = async (block: ToolUse): Promise<ToolResult> => {
    const parsed = ZoomInput.safeParse(block.input);
    if (!parsed.success) {
      return { type: "tool_result", tool_use_id: block.id, is_error: true, content: `Invalid input: ${zodSummary(parsed.error)}` };
    }
    if (zooms >= limits.zooms) {
      return {
        type: "tool_result",
        tool_use_id: block.id,
        is_error: true,
        content: "Zoom limit reached for this analysis. Continue with what you have and submit your report.",
      };
    }
    const img = imagesById.get(parsed.data.image_id);
    if (!img) {
      return {
        type: "tool_result",
        tool_use_id: block.id,
        is_error: true,
        content: `Unknown image_id "${parsed.data.image_id}". Valid IDs: ${[...imagesById.keys()].join(", ")}`,
      };
    }
    zooms++;
    progress({ type: "zoom", image: img.id, reason: parsed.data.reason });
    try {
      const crop = await zoomCrop(img.original, img, parsed.data);
      return {
        type: "tool_result",
        tool_use_id: block.id,
        content: [
          {
            type: "text",
            text: `${img.id}: region x=${parsed.data.x} y=${parsed.data.y} w=${parsed.data.width} h=${parsed.data.height} (original pixels ${crop.crop.width}x${crop.crop.height} at ${crop.crop.left},${crop.crop.top}), shown at ${crop.width}x${crop.height}.`,
          },
          { type: "image", source: { type: "base64", media_type: crop.mediaType, data: crop.data.toString("base64") } },
        ],
      };
    } catch (err) {
      return { type: "tool_result", tool_use_id: block.id, is_error: true, content: `Could not crop: ${(err as Error).message}` };
    }
  };

  const runLookup = (block: ToolUse): ToolResult => {
    const parsed = LookupInput.safeParse(block.input);
    if (!parsed.success || !options.knowledge) {
      return { type: "tool_result", tool_use_id: block.id, is_error: true, content: parsed.success ? "Lookups are not available." : `Invalid input: ${zodSummary(parsed.error)}` };
    }
    if (lookups.length >= MAX_LOOKUPS) {
      return { type: "tool_result", tool_use_id: block.id, is_error: true, content: "Lookup limit reached for this analysis. Continue with web research or submit your report." };
    }
    lookups.push(parsed.data.query);
    progress({ type: "lookup", query: parsed.data.query });
    const found = options.knowledge.search(parsed.data.query, parsed.data.kind);
    for (const u of found.urls) ledger.add(u);
    return {
      type: "tool_result",
      tool_use_id: block.id,
      content: found.count ? `${found.count} earlier finding(s):\n${found.text}` : "No earlier findings matched this query.",
    };
  };

  let badJson = 0;
  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    if (options.signal?.aborted) throw new AnalysisError("cancelled", "The review was stopped.");
    let msg: BetaMessage;
    const request = { ...baseParams, tools, messages };
    const sentKb = Math.round(Buffer.byteLength(JSON.stringify(request)) / 1024);
    turnStartedAt = Date.now();
    answeredAt = null;
    readyAt = null;
    firstBlockAt = null;
    takeJsonFixed();
    try {
      msg = await streamer(request, hooks, options.signal);
    } catch (err) {
      if (options.signal?.aborted) throw new AnalysisError("cancelled", "The review was stopped.");
      if (!(err instanceof ToolInputError)) throw err;
      // Garbled tool input there was no repairing. The turn still took its time, and the log says
      // what was wrong, so the next one can be fixed here too.
      turnTimings.push({
        ms: Date.now() - turnStartedAt,
        answered_ms: answeredAt === null ? null : answeredAt - turnStartedAt,
        sent_kb: sentKb,
        ready_ms: readyAt === null ? null : readyAt - turnStartedAt,
        first_ms: firstBlockAt === null ? null : firstBlockAt - turnStartedAt,
        output_tokens: 0,
        stop: "garbled",
        tools: [SUBMIT_TOOL],
        report: "garbled",
        ...(err.detail ? { report_issues: err.detail.slice(0, 600) } : {}),
      });
      options.note?.(`report came back as JSON that couldn't be read${err.detail ? `: ${err.detail}` : ""}`);
      if (++badJson > MAX_BAD_JSON) throw new AnalysisError("invalid_output", "The model's report came back garbled twice. Try the review again.");
      // Ask again once (there is no tool_use to answer). The same request again tends to come back
      // garbled the same way, so this time the API checks the report's JSON before sending it on:
      // the briefing fills in a part at a time instead of word by word.
      tools = buildTools(limits, options.webResearch, zoomable, knowledgeTool, true);
      progress({ type: "status", message: "The report came back garbled; asking again" });
      continue;
    }

    // A model that doesn't watch the signal (the demo) still stops here.
    if (options.signal?.aborted) throw new AnalysisError("cancelled", "The review was stopped.");
    const jsonSlip = takeJsonFixed();
    usage.input_tokens += msg.usage.input_tokens;
    usage.output_tokens += msg.usage.output_tokens;
    usage.cache_read_input_tokens += msg.usage.cache_read_input_tokens ?? 0;
    usage.cache_creation_input_tokens += msg.usage.cache_creation_input_tokens ?? 0;
    usage.web_search_requests += msg.usage.server_tool_use?.web_search_requests ?? 0;
    usage.web_fetch_requests += msg.usage.server_tool_use?.web_fetch_requests ?? 0;
    ledger.collect(msg.content);
    turnTimings.push({
      ms: Date.now() - turnStartedAt,
      answered_ms: answeredAt === null ? null : answeredAt - turnStartedAt,
      sent_kb: sentKb,
      ready_ms: readyAt === null ? null : readyAt - turnStartedAt,
      first_ms: firstBlockAt === null ? null : firstBlockAt - turnStartedAt,
      input_tokens: msg.usage.input_tokens + (msg.usage.cache_read_input_tokens ?? 0) + (msg.usage.cache_creation_input_tokens ?? 0),
      output_tokens: msg.usage.output_tokens,
      stop: msg.stop_reason ?? "unknown",
      tools: msg.content.filter((b) => b.type === "tool_use" || b.type === "server_tool_use").map((b) => (b as { name: string }).name),
      ...(msg.usage.speed === "fast" ? { speed: "fast" } : {}),
    });

    if (msg.stop_reason === "refusal") {
      const category = msg.stop_details?.category;
      throw new AnalysisError(
        "refusal",
        `The model declined to analyze this material${category ? ` (safety category: ${category})` : ""}. ` +
          "This can happen with graphic, hazardous, or otherwise sensitive content.",
      );
    }

    const toolUses = msg.content.filter((b): b is ToolUse => b.type === "tool_use");
    if (msg.stop_reason === "max_tokens" && toolUses.length > 0) {
      // A truncated tool input can still parse; never act on it.
      throw new AnalysisError("incomplete", "The model's output was cut off before the report was complete. Try again with less material.");
    }

    const submit = toolUses.find((t) => t.name === SUBMIT_TOOL);
    if (submit) {
      let parsed = ReportSchema.safeParse(submit.input);
      const thisTurn = turnTimings.at(-1)!;
      let issues = "";
      if (jsonSlip) {
        options.note?.(`report's JSON had a slip, fixed without asking Claude again: ${jsonSlip}`);
        thisTurn.report = "fixed";
        thisTurn.report_issues = `JSON: ${jsonSlip}`.slice(0, 600);
      }
      if (!parsed.success) {
        // Fix mechanical slips here rather than have Claude write the whole report again.
        const fixedInput = repairReport(submit.input);
        const repaired = ReportSchema.safeParse(fixedInput);
        issues = repaired.success ? zodSummary(parsed.error, submit.input) : zodSummary(repaired.error, fixedInput);
        options.note?.(
          repaired.success
            ? `report had small format slips, fixed without asking Claude again: ${issues}`
            : `report failed the format check, asking Claude to fix it: ${issues}`,
        );
        thisTurn.report = repaired.success ? "fixed" : "rejected";
        thisTurn.report_issues = (jsonSlip ? `JSON: ${jsonSlip}; ${issues}` : issues).slice(0, 600);
        if (repaired.success) parsed = repaired;
        else parsed = { ...parsed, error: repaired.error };
      } else if (!jsonSlip) {
        thisTurn.report = "accepted";
      }
      if (parsed.success) {
        const { report, unseen } = applyGrounding(normalizeReport(parsed.data), ledger, [
          ...evidence.urls,
          ...(evidence.page?.url ? [evidence.page.url] : []),
          ...(evidence.page?.canonical ? [evidence.page.canonical] : []),
          ...(evidence.page?.link_url ? [evidence.page.link_url] : []),
          ...evidence.remoteImages.map((r) => r.url),
        ]);
        const finishedAt = Date.now();
        const writeStart = writingStartedAt ?? finishedAt;
        return {
          report,
          model: msg.model,
          turns: turn,
          zooms,
          research: { queries: ledger.queries, fetched: ledger.fetched, lookups, urlsSeen: ledger.size, unseenCitedUrls: unseen },
          timing: { research_ms: writeStart - startedAt, writing_ms: finishedAt - writeStart, turns: turnTimings },
          usage,
        };
      }
      if (++invalidReports > MAX_INVALID_REPORTS) {
        throw new AnalysisError("invalid_output", `The model's report did not match the expected format: ${issues}`);
      }
      const results: ContentBlockParam[] = [];
      for (const t of toolUses) {
        results.push(
          t.name === SUBMIT_TOOL
            ? {
                type: "tool_result",
                tool_use_id: t.id,
                is_error: true,
                content: `The report failed validation: ${issues}. Call submit_report again with a corrected, complete report.`,
              }
            : { type: "tool_result", tool_use_id: t.id, is_error: true, content: "Not run: a report was submitted in the same turn." },
        );
      }
      messages.push({ role: "assistant", content: msg.content }, { role: "user", content: results });
      continue;
    }

    if (msg.stop_reason === "pause_turn") {
      // A long server-tool turn paused; send it back unchanged and the server resumes it.
      messages.push({ role: "assistant", content: msg.content });
      continue;
    }

    if (toolUses.length > 0) {
      const results: ContentBlockParam[] = await Promise.all(
        toolUses.map(
          async (t): Promise<ToolResult> =>
            t.name === ZOOM_TOOL
              ? runZoom(t)
              : t.name === LOOKUP_TOOL
                ? runLookup(t)
                : { type: "tool_result", tool_use_id: t.id, is_error: true, content: `Unknown tool "${t.name}".` },
        ),
      );
      addLateContext(results);
      if (turn >= MAX_TURNS - 2) results.push({ type: "text", text: NUDGE_SUBMIT });
      messages.push({ role: "assistant", content: msg.content }, { role: "user", content: results });
      continue;
    }

    // Ended (or ran out of tokens) without submitting a report.
    if (++nudges > MAX_NUDGES) {
      throw new AnalysisError("incomplete", "The model finished without submitting a report.");
    }
    progress({ type: "status", message: "Asking the model to finalize its report" });
    messages.push({ role: "assistant", content: msg.content }, { role: "user", content: NUDGE_SUBMIT });
  }
  throw new AnalysisError("incomplete", `The analysis did not finish within ${MAX_TURNS} model turns.`);
}
