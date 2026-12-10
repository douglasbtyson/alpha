import Anthropic from "@anthropic-ai/sdk";
import { BetaMessageStream } from "@anthropic-ai/sdk/lib/BetaMessageStream";
import { describe, expect, it } from "vitest";
import { analyze, AnalysisError, anthropicStreamer, leadingJson, readToolInput, ToolInputError, type Streamer } from "../src/analysis/analyzer.js";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { prepareEvidence } from "../src/analysis/evidence.js";
import { message, testConfig } from "./helpers.js";

describe("readToolInput", () => {
  it("reads valid input as it is", () => {
    expect(readToolInput('{"a": 1}')).toEqual({ ok: true, value: { a: 1 } });
    expect(readToolInput("  ")).toEqual({ ok: true, value: {} });
  });

  it("drops a stray character after a complete report, and says so", () => {
    const read = readToolInput('{"a": 1}}');
    expect(read).toMatchObject({ ok: true, value: { a: 1 } });
    expect(read.ok && read.repaired).toMatch(/stray text after the report/);
  });

  it("fixes Claude's small JSON slips, and says what was wrong and where", () => {
    const read = readToolInput(String.raw`{"headline": "Post says "free iPhones" for all", "note": "It\'s here"}`);
    expect(read).toMatchObject({ ok: true, value: { headline: 'Post says "free iPhones" for all', note: "It's here" } });
    expect(read.ok && read.repaired).toMatch(/position \d+.*near ".*free/);
  });

  it("gives up on input it can't safely fix, saying where it went wrong", () => {
    const read = readToolInput('{"verdict": {"rating": "mixed",, "x"}}');
    expect(read.ok).toBe(false);
    expect(!read.ok && read.problem).toMatch(/position \d+, near/);
  });
});

describe("leadingJson", () => {
  it("keeps the first complete JSON value and ignores what follows", () => {
    expect(leadingJson('{"a": 1, "b": "x}y"}"}')).toEqual({ a: 1, b: "x}y" });
    expect(leadingJson('  {"a": {"b": [1, 2]}}\n}')).toEqual({ a: { b: [1, 2] } });
    expect(leadingJson('{"q": "he said \\"hi\\" {"}extra')).toEqual({ q: 'he said "hi" {' });
  });

  it("returns undefined when there is no complete value", () => {
    expect(leadingJson('{"a": 1, "b": ')).toBeUndefined();
    expect(leadingJson("text")).toBeUndefined();
    expect(leadingJson('{"a": 1,}x')).toBeUndefined();
  });
});

/** A client whose stream replays these API events through the real SDK stream. */
function replayClient(events: unknown[]): Anthropic {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const e of events) controller.enqueue(new TextEncoder().encode(`${JSON.stringify(e)}\n`));
      controller.close();
    },
  });
  return { beta: { messages: { stream: () => BetaMessageStream.fromReadableStream(body) } } } as unknown as Anthropic;
}

function toolTurn(json: string) {
  const half = Math.floor(json.length / 2);
  return [
    { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_1", name: "submit_report", input: {} } },
    { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: json.slice(0, half) } },
    { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: json.slice(half) } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 1200 } },
    { type: "message_stop" },
  ];
}

describe("anthropicStreamer with unvalidated tool input", () => {
  it("passes through valid tool input untouched", async () => {
    const json = JSON.stringify(SAMPLE_NEWS_REPORT);
    const msg = await anthropicStreamer(replayClient(toolTurn(json)))({} as never, {});
    expect(msg.stop_reason).toBe("tool_use");
    expect((msg.content[0] as { input: unknown }).input).toEqual(SAMPLE_NEWS_REPORT);
  });

  it("repairs a complete report followed by a stray character (the SDK alone rejects it)", async () => {
    const json = `${JSON.stringify(SAMPLE_NEWS_REPORT)}}`;
    const deltas: string[] = [];
    const msg = await anthropicStreamer(replayClient(toolTurn(json)))({} as never, { onToolInputDelta: (_n, part) => deltas.push(part) });
    expect(msg.stop_reason).toBe("tool_use");
    expect(msg.content[0]).toMatchObject({ type: "tool_use", id: "toolu_1", name: "submit_report" });
    expect((msg.content[0] as { input: unknown }).input).toEqual(SAMPLE_NEWS_REPORT);
    expect(deltas.join("")).toBe(json);
  });

  it("fixes a report with an unescaped quote instead of asking again (the SDK alone rejects it)", async () => {
    const json = JSON.stringify(SAMPLE_NEWS_REPORT).replace(JSON.stringify(SAMPLE_NEWS_REPORT.verdict.headline), '"Post says "free" iPhones"');
    const repaired: string[] = [];
    const msg = await anthropicStreamer(replayClient(toolTurn(json)))({} as never, { onInputRepaired: (name, problem) => repaired.push(`${name}: ${problem}`) });
    expect((msg.content[0] as { input: { verdict: { headline: string } } }).input.verdict.headline).toBe('Post says "free" iPhones');
    expect(repaired).toHaveLength(1);
    expect(repaired[0]).toMatch(/^submit_report: .*position \d+/);
  });

  it("reports input that can't be repaired so the turn is asked again", async () => {
    await expect(anthropicStreamer(replayClient(toolTurn('{"verdict": {"rating": "mixed",, "x"}}')))({} as never, {})).rejects.toBeInstanceOf(ToolInputError);
    // And says what was wrong, for the server log.
    const err = await anthropicStreamer(replayClient(toolTurn('{"verdict": {"rating": "mixed",, "x"}}')))({} as never, {}).catch((e) => e);
    expect((err as ToolInputError).detail).toMatch(/position \d+, near/);
  });
});

describe("analyze with garbled report JSON", () => {
  const config = testConfig();
  const opts = { focus: [], webResearch: true, source: "web" as const, today: "2026-11-23" };
  const submit = { type: "tool_use", id: "toolu_s", name: "submit_report", input: SAMPLE_NEWS_REPORT };

  async function evidence() {
    return prepareEvidence({ files: [], frames: [], imageUrls: [], text: "A claim to check", urls: [], page: null, focus: [], webResearch: true, source: "web" }, config, () => {});
  }

  it("asks again once when the report JSON can't be read", async () => {
    let calls = 0;
    const statuses: string[] = [];
    const streamer: Streamer = async () => {
      calls++;
      if (calls === 1) throw new ToolInputError("garbled");
      return message([submit], "tool_use");
    };
    const result = await analyze(await evidence(), opts, config, streamer, (e) => e.type === "status" && statuses.push(e.message));
    expect(calls).toBe(2);
    expect(result.report.verdict.headline).toBe(SAMPLE_NEWS_REPORT.verdict.headline);
    expect(statuses).toContain("The report came back garbled; asking again");
  });

  it("asks again with the API checking the report's JSON, and logs what was wrong", async () => {
    const eager: unknown[] = [];
    const notes: string[] = [];
    const streamer: Streamer = async (params) => {
      const submitTool = (params.tools ?? []).find((t) => "name" in t && t.name === "submit_report") as Anthropic.Beta.BetaTool | undefined;
      eager.push(submitTool?.eager_input_streaming);
      if (eager.length === 1) throw new ToolInputError("garbled", 'Bad control character in string literal in JSON at position 12, near "abc"');
      return message([submit], "tool_use");
    };
    const result = await analyze(await evidence(), { ...opts, note: (line) => notes.push(line) }, config, streamer, () => {});
    // Word by word the first time (the briefing fills in live); checked by the API the second.
    expect(eager).toEqual([true, false]);
    expect(result.timing.turns.map((t) => t.report)).toEqual(["garbled", "accepted"]);
    expect(result.timing.turns[0]).toMatchObject({ stop: "garbled", tools: ["submit_report"], report_issues: expect.stringContaining("position 12") });
    expect(notes).toContain('report came back as JSON that couldn\'t be read: Bad control character in string literal in JSON at position 12, near "abc"');
  });

  it("marks a report whose JSON was fixed here as fixed", async () => {
    const notes: string[] = [];
    const streamer: Streamer = async (_params, hooks) => {
      hooks.onInputRepaired?.("submit_report", "Bad escaped character in JSON at position 40");
      return message([submit], "tool_use");
    };
    const result = await analyze(await evidence(), { ...opts, note: (line) => notes.push(line) }, config, streamer, () => {});
    expect(result.timing.turns).toHaveLength(1);
    expect(result.timing.turns[0]).toMatchObject({ report: "fixed", report_issues: "JSON: Bad escaped character in JSON at position 40" });
    expect(notes).toEqual(["report's JSON had a slip, fixed without asking Claude again: Bad escaped character in JSON at position 40"]);
  });

  it("gives up with a clear message when it happens twice", async () => {
    const streamer: Streamer = async () => {
      throw new ToolInputError("garbled");
    };
    const err = await analyze(await evidence(), opts, config, streamer, () => {}).catch((e) => e);
    expect(err).toBeInstanceOf(AnalysisError);
    expect((err as AnalysisError).code).toBe("invalid_output");
  });
});
