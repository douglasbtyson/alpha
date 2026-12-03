import Anthropic from "@anthropic-ai/sdk";
import { BetaMessageStream } from "@anthropic-ai/sdk/lib/BetaMessageStream";
import { describe, expect, it } from "vitest";
import { analyze, AnalysisError, anthropicStreamer, leadingJson, ToolInputError, type Streamer } from "../src/analysis/analyzer.js";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { prepareEvidence } from "../src/analysis/evidence.js";
import { message, testConfig } from "./helpers.js";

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

  it("reports input that can't be repaired so the turn is asked again", async () => {
    await expect(anthropicStreamer(replayClient(toolTurn('{"verdict": {"rating": "mixed",, "x"}}')))({} as never, {})).rejects.toBeInstanceOf(ToolInputError);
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

  it("gives up with a clear message when it happens twice", async () => {
    const streamer: Streamer = async () => {
      throw new ToolInputError("garbled");
    };
    const err = await analyze(await evidence(), opts, config, streamer, () => {}).catch((e) => e);
    expect(err).toBeInstanceOf(AnalysisError);
    expect((err as AnalysisError).code).toBe("invalid_output");
  });
});
