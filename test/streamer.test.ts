import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { anthropicStreamer, supportsFast } from "../src/analysis/analyzer.js";
import { message } from "./helpers.js";

type Params = Parameters<ReturnType<typeof anthropicStreamer>>[0];

/** A stand-in client: fast requests fail with `fastStatus` (if set); everything else succeeds. */
function fakeClient(fastStatus: number | null) {
  const calls: Array<{ speed: unknown; maxRetries: unknown }> = [];
  const client = {
    beta: {
      messages: {
        stream: (params: Params, options: { maxRetries?: number }) => {
          calls.push({ speed: params.speed, maxRetries: options.maxRetries });
          return {
            on: () => undefined,
            currentMessage: null,
            finalMessage: async () => {
              if (params.speed === "fast" && fastStatus) {
                throw Anthropic.APIError.generate(fastStatus, { type: "error", error: { type: "rate_limit_error", message: "busy" } }, "busy", new Headers({ "retry-after": "30" }));
              }
              return message([], "end_turn");
            },
          };
        },
      },
    },
  };
  return { client: client as unknown as Anthropic, calls };
}

const params = (speed?: "fast") => ({ model: "claude-opus-5-5", max_tokens: 100, messages: [], ...(speed ? { speed } : {}) }) as Params;

describe("fast mode", () => {
  it("is used only on models that offer it without special access", () => {
    expect(supportsFast("claude-opus-5-5")).toBe(true);
    expect(supportsFast("claude-fable-5-2")).toBe(true);
    expect(supportsFast("claude-haiku-5-5")).toBe(false);
    expect(supportsFast("claude-opus-5")).toBe(false);
  });

  it("sends fast requests without automatic retries", async () => {
    const { client, calls } = fakeClient(null);
    await anthropicStreamer(client)(params("fast"), {});
    expect(calls).toEqual([{ speed: "fast", maxRetries: 0 }]);
  });

  for (const status of [429, 529]) {
    it(`drops to standard speed when fast mode is busy (HTTP ${status}), and stays there for a while`, async () => {
      const { client, calls } = fakeClient(status);
      const lines: string[] = [];
      const stream = anthropicStreamer(client, (l) => lines.push(l));
      await stream(params("fast"), {});
      await stream(params("fast"), {});
      expect(calls).toEqual([
        { speed: "fast", maxRetries: 0 },
        { speed: undefined, maxRetries: undefined },
        { speed: undefined, maxRetries: undefined },
      ]);
      expect(lines[0]).toContain("standard speed for 30s");
    });
  }

  it("doesn't hide other errors", async () => {
    const { client } = fakeClient(400);
    await expect(anthropicStreamer(client)(params("fast"), {})).rejects.toBeInstanceOf(Anthropic.BadRequestError);
  });
});
