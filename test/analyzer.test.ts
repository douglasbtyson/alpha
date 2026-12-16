import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { analyze, AnalysisError, type ProgressEvent } from "../src/analysis/analyzer.js";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { prepareEvidence } from "../src/analysis/evidence.js";
import type { AnalysisInput } from "../src/analysis/input.js";
import { NUDGE_SUBMIT } from "../src/analysis/prompts.js";
import { message, scripted, solidPng, testConfig } from "./helpers.js";

type ToolResult = Anthropic.Beta.BetaToolResultBlockParam;

const config = testConfig();

function input(overrides: Partial<AnalysisInput> = {}): AnalysisInput {
  return {
    files: [],
    frames: [],
    imageUrls: [],
    text: "",
    urls: [],
    page: null,
    focus: [],
    webResearch: true,
    source: "web",
    ...overrides,
  };
}

const opts = { focus: [], webResearch: true, source: "web", today: "2026-11-23" };

const search = (id: string, query: string, urls: string[]) => [
  { type: "server_tool_use", id, name: "web_search", input: { query } },
  {
    type: "web_search_tool_result",
    tool_use_id: id,
    content: urls.map((url) => ({ type: "web_search_result", url, title: url, encrypted_content: "", page_age: null })),
  },
];
const submit = (report: unknown = SAMPLE_NEWS_REPORT, id = "toolu_submit") => ({ type: "tool_use", id, name: "submit_report", input: report });

async function textEvidence() {
  return prepareEvidence(input({ text: "Shark on the highway right now!" }), config);
}

describe("analyze", () => {
  it("sends a well-formed request and returns a grounded report", async () => {
    const ev = await textEvidence();
    const { streamer, calls } = scripted([
      message([...search("s1", "shark highway hoax", SAMPLE_NEWS_REPORT.sources.map((s) => s.url)), submit()], "tool_use"),
    ]);
    const events: ProgressEvent[] = [];
    const result = await analyze(ev, opts, config, streamer, (e) => events.push(e));

    const p = calls[0]!;
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.thinking).toEqual({ type: "adaptive" });
    expect(p.output_config).toEqual({ effort: "high" });
    expect(p.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(p.fallbacks).toBe("default");
    expect(p.tool_choice).toEqual({ type: "auto" });
    expect(p.max_tokens).toBe(64000);
    const sys = p.system as Array<{ cache_control?: unknown }>;
    expect(sys[0]!.cache_control).toEqual({ type: "ephemeral" });
    const names = p.tools!.map((t) => ("name" in t ? t.name : ""));
    expect(names).toEqual(["web_search", "web_fetch", "submit_report"]); // no images -> no inspect_region
    expect(p.tools!.find((t) => "name" in t && t.name === "web_search")).toMatchObject({ type: "web_search_20260209", max_uses: 8 });
    // Thorough reviews may sift results in Anthropic's code sandbox (dynamic filtering).
    expect(p.tools!.find((t) => "name" in t && t.name === "web_search")).not.toHaveProperty("allowed_callers");
    // The report schema exceeds the API's strict-grammar size limit, so it must not be strict.
    const submitTool = p.tools!.find((t) => "name" in t && t.name === "submit_report") as Anthropic.Beta.BetaTool;
    expect(submitTool.strict).toBeUndefined();
    const userContent = p.messages[0]!.content as Array<{ type: string; text?: string; cache_control?: unknown }>;
    expect(userContent[0]!.text).toContain("Today's date: 2026-11-23");
    expect(userContent.at(-1)!.cache_control).toEqual({ type: "ephemeral" });
    expect(userContent.some((b) => b.text?.includes("<user_text>"))).toBe(true);

    expect(result.report.verdict.trust_score).toBe(8);
    expect(result.report.sources.every((s) => s.seen)).toBe(true);
    expect(result.research.queries).toEqual(["shark highway hoax"]);
    expect(result.usage.input_tokens).toBe(100);
    expect(events.map((e) => e.type)).toEqual(["search", "results", "writing", "draft"]);
  });

  it("runs quick checks with low effort, few searches, no zooming, and a brevity instruction", async () => {
    const ev = await prepareEvidence(input({ files: [{ name: "p.png", mimeType: "image/png", buffer: await solidPng(400, 300, "#00aa00") }] }), config);
    const { streamer, calls } = scripted([message([submit()], "tool_use")]);
    await analyze(ev, { ...opts, mode: "quick" }, config, streamer);
    const p = calls[0]!;
    expect(p.model).toBe("claude-haiku-5-5");
    expect(p.fallbacks).toBeUndefined(); // Haiku has no server-side refusal fallback
    expect(p.output_config).toEqual({ effort: "low" });
    expect(p.speed).toBeUndefined(); // Haiku has no fast mode
    const tools = p.tools!.map((t) => ("name" in t ? t.name : ""));
    expect(tools).toEqual(["web_search", "web_fetch", "submit_report"]);
    // Quick reviews search directly, without starting a code sandbox to sift results.
    expect(p.tools!.find((t) => "name" in t && t.name === "web_search")).toMatchObject({ type: "web_search_20260209", max_uses: 2, allowed_callers: ["direct"] });
    expect(p.tools!.find((t) => "name" in t && t.name === "web_fetch")).toMatchObject({ type: "web_fetch_20260209", max_uses: 1, allowed_callers: ["direct"] });
    expect(JSON.stringify(p.messages[0]!.content)).toContain("Quick review requested");
    expect(JSON.stringify(p.messages[0]!.content)).toContain("no sections");
  });

  it("leaves the lookup tool out of quick audits (earlier findings are already in the evidence)", async () => {
    const ev = await textEvidence();
    const knowledge = { search: () => ({ text: "", urls: [], count: 0 }), priorUrls: [] };
    const names = async (mode: "quick" | "thorough") => {
      const { streamer, calls } = scripted([message([submit()], "tool_use")]);
      await analyze(ev, { ...opts, knowledge, mode }, config, streamer);
      return calls[0]!.tools!.map((t) => ("name" in t ? t.name : ""));
    };
    expect(await names("quick")).not.toContain("lookup_prior_findings");
    expect(await names("thorough")).toContain("lookup_prior_findings");
  });

  it("streams the verdict while the report is written and times both phases", async () => {
    const ev = await textEvidence();
    // Claude writes fields in schema order, which puts the verdict first.
    const { verdict, summary, ...rest } = SAMPLE_NEWS_REPORT;
    const { streamer } = scripted([message([submit({ verdict, summary, ...rest })], "tool_use")]);
    const events: ProgressEvent[] = [];
    const result = await analyze(ev, opts, config, streamer, (e) => events.push(e));
    const drafts = events.filter((e): e is Extract<ProgressEvent, { type: "draft" }> => e.type === "draft");
    expect(drafts.length).toBeGreaterThanOrEqual(1);
    expect(drafts[0]!.draft).toMatchObject({ rating: "untrustworthy" });
    expect(events.findIndex((e) => e.type === "writing")).toBeLessThan(events.findIndex((e) => e.type === "draft"));
    expect(result.timing.research_ms).toBeGreaterThanOrEqual(0);
    expect(result.timing.writing_ms).toBeGreaterThanOrEqual(0);
  });

  it("omits web tools and fallbacks when disabled", async () => {
    const ev = await textEvidence();
    const { streamer, calls } = scripted([message([submit()], "tool_use")]);
    await analyze(ev, { ...opts, webResearch: false }, testConfig({ fallbacks: false }), streamer);
    const p = calls[0]!;
    expect(p.tools!.map((t) => ("name" in t ? t.name : ""))).toEqual(["submit_report"]);
    expect(p.betas).toBeUndefined();
    expect(p.fallbacks).toBeUndefined();
    const text = JSON.stringify(p.messages[0]!.content);
    expect(text).toContain("Web research is disabled");
  });

  it("runs Opus in fast mode, records each turn, and can turn fast mode off", async () => {
    const ev = await textEvidence();
    const fast = scripted([message([submit()], "tool_use", { usage: { ...message([], "end_turn").usage, output_tokens: 900, speed: "fast" } })]);
    const result = await analyze(ev, opts, config, fast.streamer);
    expect(fast.calls[0]!.speed).toBe("fast");
    expect(result.timing.turns).toHaveLength(1);
    expect(result.timing.turns[0]).toMatchObject({ output_tokens: 900, stop: "tool_use", tools: ["submit_report"], speed: "fast" });
    const turn = result.timing.turns[0]!;
    expect(turn.sent_kb).toBeGreaterThan(0);
    expect(turn.answered_ms).toBeGreaterThanOrEqual(0);
    expect(turn.ready_ms).toBeGreaterThanOrEqual(turn.answered_ms!);
    expect(turn.first_ms).toBeGreaterThanOrEqual(turn.ready_ms!);

    const standard = scripted([message([submit()], "tool_use")]);
    await analyze(ev, opts, testConfig({ fastMode: false }), standard.streamer);
    expect(standard.calls[0]!.speed).toBeUndefined();
  });

  it("adds context that arrived during the audit at its next turn, once", async () => {
    const ev = await textEvidence();
    const lookup = { type: "tool_use", id: "toolu_lookup", name: "lookup_prior_findings", input: { query: "shark highway", kind: "any" } };
    const { streamer, calls } = scripted([message([lookup], "tool_use"), message([lookup], "tool_use"), message([submit()], "tool_use")]);
    const knowledge = { search: () => ({ text: "", urls: [], count: 0 }), priorUrls: [] };
    let late: string | null = "STORY: shark photo (arrived late)";
    const lateContext = () => {
      const text = late;
      late = null;
      return text;
    };
    await analyze(ev, { ...opts, knowledge, lateContext }, config, streamer);
    const added = (i: number) => JSON.stringify(calls[i]!.messages.at(-1)!.content);
    expect(added(1)).toContain("arrived late");
    expect(added(2)).not.toContain("arrived late");
  });

  it("counts the sources that come with late context as seen", async () => {
    const ev = await textEvidence();
    const lookup = { type: "tool_use", id: "toolu_lookup", name: "lookup_prior_findings", input: { query: "shark highway", kind: "any" } };
    const { streamer, calls } = scripted([message([lookup], "tool_use"), message([submit()], "tool_use")]);
    const knowledge = { search: () => ({ text: "", urls: [], count: 0 }), priorUrls: [] };
    let late: { text: string; urls: string[] } | null = { text: "Claim database: CONFIRMED FALSE", urls: ["https://example.org/confirmed-source"] };
    const lateContext = () => {
      const now = late;
      late = null;
      return now;
    };
    const result = await analyze(ev, { ...opts, knowledge, lateContext }, config, streamer);
    expect(JSON.stringify(calls[1]!.messages.at(-1)!.content)).toContain("CONFIRMED FALSE");
    expect(result.research.urlsSeen).toBeGreaterThanOrEqual(1);
  });

  it("stops between turns when its signal fires", async () => {
    const ev = await textEvidence();
    const stop = new AbortController();
    const lookup = { type: "tool_use", id: "toolu_lookup", name: "lookup_prior_findings", input: { query: "q", kind: "any" } };
    const { streamer, calls } = scripted([
      () => {
        stop.abort();
        return message([lookup], "tool_use");
      },
      message([submit()], "tool_use"),
    ]);
    const knowledge = { search: () => ({ text: "", urls: [], count: 0 }), priorUrls: [] };
    await expect(analyze(ev, { ...opts, knowledge, signal: stop.signal }, config, streamer)).rejects.toMatchObject({ code: "cancelled" });
    expect(calls).toHaveLength(1);
  });

  it("flags cited URLs the research never surfaced", async () => {
    const ev = await textEvidence();
    const { streamer } = scripted([message([...search("s1", "q", [SAMPLE_NEWS_REPORT.sources[0]!.url]), submit()], "tool_use")]);
    const result = await analyze(ev, opts, config, streamer);
    expect(result.report.sources.map((s) => s.seen)).toEqual([true, false]);
    expect(result.research.unseenCitedUrls).toEqual([SAMPLE_NEWS_REPORT.sources[1]!.url]);
  });

  it("resumes a paused server-tool turn without adding a user message", async () => {
    const ev = await textEvidence();
    const paused = message(search("s1", "q", ["https://a.example"]), "pause_turn");
    const { streamer, calls } = scripted([paused, message([submit()], "tool_use")]);
    const result = await analyze(ev, opts, config, streamer);
    expect(result.turns).toBe(2);
    const second = calls[1]!.messages;
    expect(second).toHaveLength(2);
    expect(second[1]!.role).toBe("assistant");
    expect(second[1]!.content).toEqual(paused.content);
  });

  it("nudges once when the model ends without submitting", async () => {
    const ev = await textEvidence();
    const { streamer, calls } = scripted([message([{ type: "text", text: "It is fake.", citations: null }], "end_turn"), message([submit()], "tool_use")]);
    const result = await analyze(ev, opts, config, streamer);
    expect(result.turns).toBe(2);
    expect(calls[1]!.messages.at(-1)).toEqual({ role: "user", content: NUDGE_SUBMIT });
  });

  it("gives up after repeated nudges", async () => {
    const ev = await textEvidence();
    const idle = () => message([{ type: "text", text: "Hmm.", citations: null }], "end_turn");
    const { streamer } = scripted([idle, idle, idle]);
    await expect(analyze(ev, opts, config, streamer)).rejects.toMatchObject({ code: "incomplete" });
  });

  it("returns validation errors for a malformed report and accepts the corrected one", async () => {
    const ev = await textEvidence();
    const bad = { ...SAMPLE_NEWS_REPORT, verdict: { rating: "great" } };
    const { streamer, calls } = scripted([message([submit(bad, "t1")], "tool_use"), message([submit(SAMPLE_NEWS_REPORT, "t2")], "tool_use")]);
    const result = await analyze(ev, opts, config, streamer);
    expect(result.turns).toBe(2);
    const feedback = calls[1]!.messages.at(-1)!.content as ToolResult[];
    expect(feedback[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1", is_error: true });
    expect(String(feedback[0]!.content)).toContain("verdict");
  });

  it("fixes small format slips itself instead of asking for the whole report again", async () => {
    const ev = await textEvidence();
    const { verdict, site: _site, ...rest } = SAMPLE_NEWS_REPORT;
    const sloppy = {
      ...rest,
      verdict: { ...verdict, rating: "Untrustworthy", trust_score: "12", would_raise: null },
      background: { simple: SAMPLE_NEWS_REPORT.background.simple },
      red_flags: SAMPLE_NEWS_REPORT.red_flags.map(({ short: _short, ...f }) => f),
      limitations: "Quick audit.",
    };
    const { streamer, calls } = scripted([message([submit(sloppy, "t1")], "tool_use")]);
    const notes: string[] = [];
    const result = await analyze(ev, { ...opts, note: (l) => notes.push(l) }, config, streamer);
    expect(calls).toHaveLength(1);
    expect(result.report.verdict).toMatchObject({ rating: "untrustworthy", trust_score: 12, would_raise: "" });
    expect(result.report.background.sections).toEqual([]);
    expect(result.report.site).toMatchObject({ domain: "", score: 50 });
    expect(result.report.limitations).toEqual(["Quick audit."]);
    expect(result.timing.turns[0]!.report).toBe("fixed");
    expect(result.timing.turns[0]!.report_issues).toContain("would_raise");
    expect(notes[0]).toContain("fixed without asking Claude again");
  });

  it("accepts green flags written like red flags (objects), keeping their text", async () => {
    const ev = await textEvidence();
    const greens = [
      { description: "Story confirmed by the Associated Press", short: "AP confirms", category: "news" },
      { short: "Decade-old domain", severity: "low" },
      { category: "vendor", note: "Clear return policy" },
    ];
    const { streamer, calls } = scripted([message([submit({ ...SAMPLE_NEWS_REPORT, green_flags: greens }, "t1")], "tool_use")]);
    const result = await analyze(ev, opts, config, streamer);
    expect(calls).toHaveLength(1);
    expect(result.report.green_flags).toEqual(["Story confirmed by the Associated Press", "Decade-old domain", "Clear return policy"]);
    expect(result.timing.turns[0]!.report).toBe("fixed");
    expect(result.timing.turns[0]!.report_issues).toContain("green_flags.0");
  });

  it("maps a rating word from a similar list to the field's own word", async () => {
    const ev = await textEvidence();
    const news = { ...SAMPLE_NEWS_REPORT.news!, rating: "unverifiable" };
    const { streamer, calls } = scripted([message([submit({ ...SAMPLE_NEWS_REPORT, news }, "t1")], "tool_use")]);
    const result = await analyze(ev, opts, config, streamer);
    expect(calls).toHaveLength(1);
    expect(result.report.news!.rating).toBe("unverified");
    expect(result.timing.turns[0]!.report_issues).toContain('news.rating: Invalid option');
    expect(result.timing.turns[0]!.report_issues).toContain('(got "unverifiable")');
  });

  it("still sends back what it can't fix, listing only what is left", async () => {
    const ev = await textEvidence();
    const bad = { ...SAMPLE_NEWS_REPORT, summary: null, verdict: { ...SAMPLE_NEWS_REPORT.verdict, rating: "great" } };
    const { streamer, calls } = scripted([message([submit(bad, "t1")], "tool_use"), message([submit(SAMPLE_NEWS_REPORT, "t2")], "tool_use")]);
    const notes: string[] = [];
    const result = await analyze(ev, { ...opts, note: (l) => notes.push(l) }, config, streamer);
    expect(result.timing.turns.map((t) => t.report)).toEqual(["rejected", "accepted"]);
    expect(result.timing.turns[0]!.report_issues).toContain('verdict.rating: Invalid option');
    expect(result.timing.turns[0]!.report_issues).toContain('(got "great")');
    expect(result.timing.turns[1]!.report_issues).toBeUndefined();
    const feedback = String((calls[1]!.messages.at(-1)!.content as ToolResult[])[0]!.content);
    expect(feedback).toContain("verdict.rating");
    expect(feedback).not.toContain("summary");
    expect(notes[0]).toContain("asking Claude to fix it");
  });

  it("serves inspect_region zoom-ins from the original image", async () => {
    const ev = await prepareEvidence(input({ files: [{ name: "post.png", mimeType: "image/png", buffer: await solidPng(800, 600, "#00aa00") }] }), config);
    const zoom = { type: "tool_use", id: "z1", name: "inspect_region", input: { image_id: "img1", x: 10, y: 20, width: 100, height: 50, reason: "check hands" } };
    const { streamer, calls } = scripted([message([zoom], "tool_use"), message([submit()], "tool_use")]);
    const events: ProgressEvent[] = [];
    const result = await analyze(ev, opts, config, streamer, (e) => events.push(e));
    const zoomTool = calls[0]!.tools!.find((t) => "name" in t && t.name === "inspect_region") as Anthropic.Beta.BetaTool;
    expect(zoomTool.strict).toBe(true);
    const results = calls[1]!.messages.at(-1)!.content as ToolResult[];
    expect(results[0]!.tool_use_id).toBe("z1");
    expect(results[0]!.is_error).toBeUndefined();
    const parts = results[0]!.content as Array<{ type: string }>;
    expect(parts.map((b) => b.type)).toEqual(["text", "image"]);
    expect(result.zooms).toBe(1);
    expect(events).toContainEqual({ type: "zoom", image: "img1", reason: "check hands" });
  });

  it("rejects zooms into unknown images and past the zoom budget", async () => {
    const ev = await prepareEvidence(input({ files: [{ name: "p.png", mimeType: "image/png", buffer: await solidPng(200, 200) }] }), config);
    const z = (id: string, image: string) => ({ type: "tool_use", id, name: "inspect_region", input: { image_id: image, x: 0, y: 0, width: 50, height: 50, reason: "r" } });
    const { streamer, calls } = scripted([message([z("a", "img9"), z("b", "img1"), z("c", "img1")], "tool_use"), message([submit()], "tool_use")]);
    await analyze(ev, opts, testConfig({ maxZooms: 1 }), streamer);
    const results = calls[1]!.messages.at(-1)!.content as ToolResult[];
    expect(results.map((r) => r.is_error ?? false)).toEqual([true, false, true]);
    expect(String(results[0]!.content)).toContain("Unknown image_id");
    expect(String(results[2]!.content)).toContain("Zoom limit");
  });

  it("lets the model look up earlier findings and counts their sources as researched", async () => {
    const ev = await textEvidence();
    ev.priorFindings = "1. CLAIM: Shark on the highway \u2192 contradicted.";
    const searches: Array<[string, string]> = [];
    const knowledge = {
      search: (query: string, kind: string) => {
        searches.push([query, kind]);
        return { text: "1. CLAIM: ...", urls: [SAMPLE_NEWS_REPORT.sources[1]!.url], count: 1 };
      },
      priorUrls: [SAMPLE_NEWS_REPORT.sources[0]!.url],
    };
    const lookup = { type: "tool_use", id: "l1", name: "lookup_prior_findings", input: { query: "shark highway", kind: "claim" } };
    const { streamer, calls } = scripted([message([lookup], "tool_use"), message([submit()], "tool_use")]);
    const events: ProgressEvent[] = [];
    const result = await analyze(ev, { ...opts, knowledge }, config, streamer, (e) => events.push(e));

    expect(calls[0]!.tools!.map((t) => ("name" in t ? t.name : ""))).toEqual(["web_search", "web_fetch", "lookup_prior_findings", "submit_report"]);
    expect(JSON.stringify(calls[0]!.messages[0]!.content)).toContain("Prior troonooz findings");
    expect(searches).toEqual([["shark highway", "claim"]]);
    const results = calls[1]!.messages.at(-1)!.content as ToolResult[];
    expect(String(results[0]!.content)).toContain("1 earlier finding");
    expect(events).toContainEqual({ type: "lookup", query: "shark highway" });
    expect(result.research.lookups).toEqual(["shark highway"]);
    // Both cited sources came from earlier findings rather than this run's web research.
    expect(result.report.sources.every((s) => s.seen)).toBe(true);
  });

  it("raises a refusal with its category", async () => {
    const ev = await textEvidence();
    const { streamer } = scripted([message([], "refusal", { stop_details: { type: "refusal", category: "cyber", explanation: null } as never })]);
    const err = await analyze(ev, opts, config, streamer).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AnalysisError);
    expect(err).toMatchObject({ code: "refusal" });
    expect((err as Error).message).toContain("cyber");
  });

  it("never acts on a tool call truncated by max_tokens", async () => {
    const ev = await textEvidence();
    const { streamer } = scripted([message([submit()], "max_tokens")]);
    await expect(analyze(ev, opts, config, streamer)).rejects.toMatchObject({ code: "incomplete" });
  });
});
